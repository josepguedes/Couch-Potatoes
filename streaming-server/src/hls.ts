/**
 * On-demand HLS conversion for files the browser can't decode (e.g. MKV with
 * AC3/DTS audio, HEVC, 10-bit H.264). The playlist lists every segment up front
 * (VOD), so the player shows the full length and can seek anywhere; ffmpeg only
 * converts from where the player is watching. A seek far away restarts ffmpeg
 * there. Keyframes are forced every SEG seconds (`t` counts from the start of
 * each run) so segments from different runs line up exactly.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { availableParallelism, constants, setPriority } from 'node:os';
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { encoder, encoderReady, maxHeight, SOFTWARE, useSoftware } from './encoder.ts';
import { config } from './config.ts';
import { StreamError } from './errors.ts';
import { log } from './log.ts';
import { ffmpegPath, probe, type MediaInfo } from './media.ts';
import { forgetRemote, localUrl } from './remote.ts';
import { directUrl, forgetTarget, knownTarget } from './resolve.ts';

const SEG = config.hls.segmentSeconds;
/** Wait for the running ffmpeg instead of restarting when the segment is this close ahead. */
const LOOKAHEAD = 4;
/**
 * Pause ffmpeg when it is this many segments ahead of the player (saves CPU and disk). Six
 * minutes of head start: a weak source can dip or stop for a while without the film noticing.
 */
const MAX_AHEAD = availableParallelism() <= 4 ? 20 : 60;
const SEGMENT_WAIT_MS = 90_000;
/** Fewer segments than this ahead of the player: the viewer is close to running dry. */
const HEALTHY_AHEAD = 4;
/** A conversion nobody has asked a segment of for this long isn't being watched. */
const WATCHING_MS = 20_000;

const live = new Set<HlsSession>();

/**
 * Does the video being watched need the connection to itself right now? Background reading of
 * the same file (subtitle sync) waits while it does: on a line of 4 MB/s a film of 1 MB/s and
 * a few 60 MB reads can't all be served, and it is the film that stops.
 */
export function playbackNeeds(): boolean {
  if (!config.hls.playbackFirst) return false;
  for (const session of live) if (session.hungry()) return true;
  return false;
}

type Job = {
  proc: ChildProcess;
  start: number;
  cursor: number;
  paused: boolean;
  exited: boolean;
  error: string;
};

const canSignal = process.platform !== 'win32';

class HlsSession {
  readonly key: string;
  readonly input: string;
  readonly dir: string;
  readonly info: MediaInfo;
  /** Which audio track of the file is converted (the original-language one). */
  readonly audioIndex: number;
  readonly duration: number;
  readonly segments: number;
  lastAccess = Date.now();
  #job: Job | null = null;
  /** The file's final address and the one ffmpeg reads it from (this server's copy of its ends). */
  #proxied: { target: string; url: string } | null = null;
  #lastRequested = 0;
  /** Segment requests waiting for ffmpeg right now: someone is watching and has run dry. */
  #waiting = 0;
  readonly #ticker: NodeJS.Timeout;

  constructor(key: string, input: string, dir: string, info: MediaInfo, audioIndex = 0) {
    this.key = key;
    this.audioIndex = audioIndex;
    this.input = input;
    this.dir = dir;
    this.info = info;
    this.duration = info.durationSec!;
    this.segments = Math.ceil(this.duration / SEG);
    this.#ticker = setInterval(() => this.#throttle(), 1000);
    this.#ticker.unref();
    live.add(this);
  }

  /**
   * Is someone watching this and short of video? A segment is being waited for, or ffmpeg is
   * less than a few segments ahead of what the player asked for last.
   */
  hungry(): boolean {
    if (Date.now() - this.lastAccess > WATCHING_MS) return false;
    if (this.#waiting > 0) return true;
    const job = this.#job;
    return Boolean(job && !job.exited && job.cursor - this.#lastRequested < HEALTHY_AHEAD);
  }

  playlist(): string {
    const lines = [
      '#EXTM3U',
      '#EXT-X-VERSION:3',
      `#EXT-X-TARGETDURATION:${SEG}`,
      '#EXT-X-MEDIA-SEQUENCE:0',
      '#EXT-X-PLAYLIST-TYPE:VOD',
      '#EXT-X-INDEPENDENT-SEGMENTS',
    ];
    for (let i = 0; i < this.segments; i++) {
      const len = Math.min(SEG, this.duration - i * SEG);
      lines.push(`#EXTINF:${len.toFixed(3)},`, `${this.key}/seg-${i}.ts`);
    }
    lines.push('#EXT-X-ENDLIST', '');
    return lines.join('\n');
  }

  #file = (n: number) => path.join(this.dir, `seg-${n}.ts`);

  /** Path of segment `n` once it has been written (temp_file makes the write atomic). */
  async segment(n: number, signal: AbortSignal): Promise<string> {
    if (!Number.isInteger(n) || n < 0 || n >= this.segments)
      throw new StreamError('not_found', 404, 'No such segment');
    this.lastAccess = Date.now();
    this.#lastRequested = n;
    const file = this.#file(n);
    if (existsSync(file)) return file;

    const elsewhere = (j: Job | null) => !j || j.exited || n < j.start || n > j.cursor + LOOKAHEAD;
    // A new run of ffmpeg: find the file's final address first, unless still known, and have
    // the start and end of the file at hand so ffmpeg's jumping about in it is quick.
    if (elsewhere(this.#job)) {
      await directUrl(this.input);
      const target = knownTarget(this.input);
      this.#proxied = { target, url: await localUrl(target) };
    }
    if (elsewhere(this.#job)) this.#startAt(n);
    else this.#resume();

    const started = Date.now();
    const first = this.#job?.start === n;
    this.#waiting++;
    try {
      while (!existsSync(file)) {
        if (signal.aborted) throw new StreamError('aborted', 499, 'Client went away');
        const current = this.#job;
        if (current?.exited && !existsSync(file)) {
          throw new StreamError(
            'transcode_failed',
            500,
            current.error || 'ffmpeg stopped before this segment',
          );
        }
        if (Date.now() - started > SEGMENT_WAIT_MS)
          throw new StreamError('transcode_timeout', 504, 'Converting took too long');
        await new Promise((r) => setTimeout(r, 150));
      }
    } finally {
      this.#waiting--;
    }
    // In the app's log, so a slow computer says how slow.
    if (first)
      log(`hls ${this.key}: segment ${n} after ${((Date.now() - started) / 1000).toFixed(1)} s`);
    return file;
  }

  #startAt(n: number): void {
    this.#kill();
    const startSec = n * SEG;
    const video = encoder();
    const target = knownTarget(this.input);
    const source = this.#proxied?.target === target ? this.#proxied.url : target;
    const args = [
      '-hide_banner',
      '-loglevel',
      'error',
      '-nostdin',
      // Windows can't pause ffmpeg, so it would convert the whole film flat out and take
      // the PC with it: there it reads at 2× playback speed after a first minute.
      ...(canSignal ? [] : ['-readrate', '2', '-readrate_initial_burst', '60']),
      ...video.input,
      '-ss',
      String(startSec),
      '-copyts',
      '-i',
      source,
      '-map',
      '0:v:0',
      '-map',
      `0:a:${this.audioIndex}?`,
      '-sn',
      '-dn',
      ...video.output,
      '-vf',
      `scale=-2:'trunc(min(${maxHeight()},ih)/2)*2',format=yuv420p`,
      '-force_key_frames',
      `expr:gte(t,n_forced*${SEG})`,
      '-c:a',
      'aac',
      '-ac',
      '2',
      '-b:a',
      '160k',
      '-f',
      'hls',
      '-hls_time',
      String(SEG),
      '-hls_list_size',
      '0',
      '-hls_segment_type',
      'mpegts',
      '-start_number',
      String(n),
      '-hls_flags',
      'temp_file+independent_segments',
      '-hls_segment_filename',
      path.join(this.dir, 'seg-%d.ts'),
      path.join(this.dir, `run-${n}.m3u8`),
    ];
    log(`hls ${this.key}: ffmpeg from segment ${n} (${startSec}s, ${video.name})`);
    const proc = spawn(ffmpegPath!, args, {
      stdio: ['ignore', 'ignore', 'pipe'],
      windowsHide: true,
    });
    // Windows: the app and the video being shown go first, the conversion takes what is left.
    if (process.platform === 'win32' && proc.pid) {
      try {
        setPriority(proc.pid, constants.priority.PRIORITY_BELOW_NORMAL);
      } catch {
        // it already ended
      }
    }
    const job: Job = { proc, start: n, cursor: n, paused: false, exited: false, error: '' };
    proc.stderr!.setEncoding('utf8');
    proc.stderr!.on('data', (d: string) => {
      if (job.error.length < 4000) job.error += d;
    });
    proc.on('error', (err) => {
      job.exited = true;
      job.error ||= err.message;
    });
    proc.on('close', (code, sig) => {
      job.exited = true;
      // The video chip gave up on this file: convert in software from the same place.
      const failed = Boolean(code && sig !== 'SIGKILL');
      if (failed && this.#job === job) {
        if (source !== target) {
          // Read through the kept copy of the file's ends: once more straight from its server.
          this.#proxied = null;
          forgetRemote(target);
          this.#startAt(n);
          // The remembered address may have expired: ask the link again before anything else.
        } else if (source !== this.input) {
          forgetTarget(this.input);
          this.#startAt(n);
        } else if (video !== SOFTWARE) {
          useSoftware();
          this.#startAt(n);
        }
      }
      if (code && code !== 0 && sig !== 'SIGKILL')
        log(`hls ${this.key}: ffmpeg exited ${code}: ${job.error.trim().slice(0, 300)}`);
    });
    this.#job = job;
  }

  #resume(): void {
    const job = this.#job;
    if (job?.paused && !job.exited && canSignal) {
      job.proc.kill('SIGCONT');
      job.paused = false;
    }
  }

  /** Advances the job's cursor and pauses/resumes ffmpeg relative to the player. */
  #throttle(): void {
    const job = this.#job;
    if (!job || job.exited) return;
    while (job.cursor < this.segments && existsSync(this.#file(job.cursor))) job.cursor++;
    if (!canSignal) return;
    const ahead = job.cursor - this.#lastRequested;
    if (!job.paused && ahead > MAX_AHEAD) {
      job.proc.kill('SIGSTOP');
      job.paused = true;
    } else if (job.paused && ahead < MAX_AHEAD / 2) {
      this.#resume();
    }
  }

  #kill(): void {
    const job = this.#job;
    if (!job || job.exited) return;
    if (job.paused && canSignal) job.proc.kill('SIGCONT');
    job.proc.kill('SIGKILL');
    job.exited = true;
  }

  /** Nobody is watching this one now; a segment asked for again restarts it. */
  stop(): void {
    this.#kill();
  }

  async close(): Promise<void> {
    clearInterval(this.#ticker);
    live.delete(this);
    this.#kill();
    await rm(this.dir, { recursive: true, force: true });
  }
}

export class HlsManager {
  readonly #sessions = new Map<string, Promise<HlsSession>>();
  readonly #sweeper: NodeJS.Timeout;

  constructor() {
    this.#sweeper = setInterval(() => void this.#sweep(), 30_000);
    this.#sweeper.unref();
  }

  static keyOf(input: string, audioIndex = 0): string {
    return createHash('sha1').update(`${input}#a${audioIndex}`).digest('hex').slice(0, 16);
  }

  /** Probes `input` and prepares a conversion for it (reused for the same input). */
  open(input: string, audioIndex = 0): Promise<HlsSession> {
    if (!ffmpegPath)
      return Promise.reject(new StreamError('no_ffmpeg', 501, 'ffmpeg is not available'));
    const key = HlsManager.keyOf(input, audioIndex);
    // Another audio track of the same film: the old conversion would keep the PC busy.
    for (const [other, pending] of this.#sessions) {
      if (other === key) continue;
      void pending.then((s) => s.input === input && s.stop()).catch(() => {});
    }
    let session = this.#sessions.get(key);
    if (!session) {
      session = (async () => {
        const [info] = await Promise.all([probe(input), encoderReady()]);
        if (!info.video) throw new StreamError('no_video', 422, 'The file has no video track');
        if (!info.durationSec)
          throw new StreamError('unknown_duration', 422, 'The video length is unknown');
        const dir = path.join(config.dataDir, 'hls', key);
        await rm(dir, { recursive: true, force: true });
        await mkdir(dir, { recursive: true });
        log(
          `hls ${key}: ${info.container} ${info.video.codec}/${info.audio[0]?.codec ?? 'no audio'} ${Math.round(info.durationSec)}s`,
        );
        // A track number the file doesn't have falls back to the first one.
        return new HlsSession(
          key,
          input,
          dir,
          info,
          audioIndex < info.audio.length ? audioIndex : 0,
        );
      })();
      this.#sessions.set(key, session);
      session.catch(() => this.#sessions.delete(key));
    }
    return session;
  }

  get(key: string): Promise<HlsSession> | undefined {
    return this.#sessions.get(key);
  }

  async closeAll(): Promise<void> {
    clearInterval(this.#sweeper);
    const all = [...this.#sessions.values()];
    this.#sessions.clear();
    await Promise.allSettled(all.map(async (s) => (await s).close()));
  }

  async #sweep(): Promise<void> {
    const now = Date.now();
    for (const [key, pending] of this.#sessions) {
      const session = await pending.catch(() => null);
      if (session && now - session.lastAccess > config.hls.idleTimeoutMs) {
        this.#sessions.delete(key);
        log(`hls ${key}: stopped (idle)`);
        await session.close();
      }
    }
  }
}
