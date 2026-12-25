/**
 * Subtitle tracks embedded in a video (MKV/MP4 with SRT, ASS, mov_text…), converted
 * to WebVTT. One ffmpeg run extracts every text track of a file at once; the files
 * grow as ffmpeg reads through the video, so the player can show what's ready and
 * ask again later (`complete` tells it when to stop asking).
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.ts';
import { StreamError } from './errors.ts';
import { log } from './log.ts';
import { ffmpegPath, type SubtitleTrack } from './media.ts';
import { localUrl } from './remote.ts';
import { directUrl } from './resolve.ts';

/** The player asks every 8–15 s while it needs a track: stop soon after it stops asking. */
const IDLE_MS = 75_000;
const EMPTY = 'WEBVTT\n\n';

type Extraction = {
  dir: string;
  proc: ChildProcess;
  done: boolean;
  error: string;
  lastAccess: number;
  release: () => void;
  /** Info hash when reading one of our torrents. */
  torrent: string | null;
};

export class SubtitleExtractor {
  readonly #jobs = new Map<string, Extraction>();
  /** Being started: requests arriving together must not each run ffmpeg over the file. */
  readonly #starting = new Map<string, Promise<Extraction>>();
  readonly #sweeper: NodeJS.Timeout;

  constructor() {
    this.#sweeper = setInterval(() => void this.#sweep(), 60_000);
    this.#sweeper.unref();
  }

  /**
   * WebVTT for track `index` of `input` so far. `acquire` keeps a torrent open while
   * ffmpeg reads it.
   */
  async read(
    input: string,
    tracks: SubtitleTrack[],
    index: number,
    acquire: () => () => void,
    opts: { ffmpegInput?: string; torrent?: string } = {},
  ): Promise<{ vtt: string; complete: boolean }> {
    if (!tracks.some((t) => t.index === index))
      throw new StreamError('not_found', 404, 'No such text subtitle track');
    const job = await this.#start(input, tracks, acquire, opts);
    job.lastAccess = Date.now();
    const vtt = await readFile(path.join(job.dir, `${index}.vtt`), 'utf8').catch(() => EMPTY);
    if (job.done && job.error && vtt.trim() === 'WEBVTT')
      throw new StreamError('subtitle_failed', 500, job.error.trim().slice(0, 300));
    return { vtt, complete: job.done };
  }

  #start(
    input: string,
    tracks: SubtitleTrack[],
    acquire: () => () => void,
    opts: { ffmpegInput?: string; torrent?: string },
  ): Promise<Extraction> {
    const pending = this.#starting.get(input);
    if (pending) return pending;
    const job = this.#spawn(input, tracks, acquire, opts).finally(() =>
      this.#starting.delete(input),
    );
    this.#starting.set(input, job);
    return job;
  }

  async #spawn(
    input: string,
    tracks: SubtitleTrack[],
    acquire: () => () => void,
    opts: { ffmpegInput?: string; torrent?: string },
  ): Promise<Extraction> {
    const key = createHash('sha1').update(input).digest('hex').slice(0, 16);
    const existing = this.#jobs.get(key);
    if (existing) return existing;
    if (!ffmpegPath) throw new StreamError('no_ffmpeg', 501, 'ffmpeg is not available');

    const dir = path.join(config.dataDir, 'subs', key);
    await mkdir(dir, { recursive: true });
    const outputs = tracks.flatMap((t) => [
      '-map',
      `0:${t.index}`,
      '-c:s',
      'webvtt',
      '-flush_packets',
      '1',
      '-f',
      'webvtt',
      path.join(dir, `${t.index}.vtt`),
    ]);
    // A debrid link goes to its final address (ffmpeg would otherwise follow the redirect
    // itself, taking seconds) and through the kept start and end of the file.
    const source = opts.ffmpegInput ?? (await localUrl(await directUrl(input), 'low'));
    const proc = spawn(
      ffmpegPath,
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-nostdin',
        '-y',
        // Reading a whole remote file at full speed would take the link from the video being
        // watched, so it is read at twice the speed it plays at.
        ...(/^https?:/i.test(source) ? ['-readrate', '2'] : []),
        '-i',
        source,
        ...outputs,
      ],
      { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true },
    );
    const job: Extraction = {
      dir,
      proc,
      done: false,
      error: '',
      lastAccess: Date.now(),
      release: acquire(),
      torrent: opts.torrent ?? null,
    };
    proc.stderr!.setEncoding('utf8');
    proc.stderr!.on('data', (d: string) => {
      if (job.error.length < 4000) job.error += d;
    });
    const finish = () => {
      if (job.done) return;
      job.done = true;
      job.release();
    };
    proc.on('error', (err) => {
      job.error ||= err.message;
      finish();
    });
    proc.on('close', (code) => {
      if (code) log(`subs ${key}: ffmpeg exited ${code}: ${job.error.trim().slice(0, 200)}`);
      else job.error = '';
      finish();
    });
    log(`subs ${key}: extracting ${tracks.length} track(s)`);
    this.#jobs.set(key, job);
    return job;
  }

  async #stop(key: string, job: Extraction): Promise<void> {
    this.#jobs.delete(key);
    if (!job.done) job.proc.kill('SIGKILL');
    job.release();
    await rm(job.dir, { recursive: true, force: true }).catch(() => {});
  }

  /** Stops extraction from a torrent that was closed. */
  async stopTorrent(infoHash: string): Promise<void> {
    for (const [key, job] of this.#jobs) if (job.torrent === infoHash) await this.#stop(key, job);
  }

  async #sweep(): Promise<void> {
    const now = Date.now();
    for (const [key, job] of this.#jobs) {
      if (now - job.lastAccess > IDLE_MS) await this.#stop(key, job);
    }
  }

  async closeAll(): Promise<void> {
    clearInterval(this.#sweeper);
    await Promise.allSettled([...this.#jobs].map(([k, j]) => this.#stop(k, j)));
  }
}
