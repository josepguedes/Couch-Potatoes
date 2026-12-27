/**
 * Live TV: a channel's stream (MPEG-TS from an IPTV source) turned into a live HLS
 * playlist the browser can play. Unlike hls.ts there is no length and no seeking: ffmpeg
 * runs while someone watches, keeps the last few segments and is stopped when nobody asks
 * for the playlist any more. H.264 is copied as it is; anything else is converted.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.ts';
import { encoder, encoderReady, maxHeight } from './encoder.ts';
import { StreamError } from './errors.ts';
import { log } from './log.ts';
import { ffmpegPath, parseFfmpegInfo } from './media.ts';
import { assertPublicUrl } from './netguard.ts';

const SEG = 4;
const LIST = 8;
/** Stopped when nobody has asked for the playlist or a segment for this long. */
const IDLE_MS = 30_000;
/** Channels converted at once; the least recently watched one makes room. */
const MAX_SESSIONS = 2;
/** The first segments of a channel can take a while to arrive. */
const START_WAIT_MS = 40_000;

/** The ffmpeg options that send a channel's own request headers. */
const headerArgs = (h: LiveHeaders): string[] => [
  ...(h.userAgent ? ['-user_agent', h.userAgent] : []),
  ...(h.referer ? ['-referer', h.referer] : []),
];

/** Is the channel's video H.264 (so it can be copied as it is)? Reads it with its headers. */
function isH264(input: string, headers: LiveHeaders): Promise<boolean> {
  return new Promise((resolve) => {
    const proc = spawn(
      ffmpegPath!,
      ['-hide_banner', '-nostdin', ...headerArgs(headers), '-i', input],
      {
        windowsHide: true,
        stdio: ['ignore', 'ignore', 'pipe'],
      },
    );
    let stderr = '';
    proc.stderr.setEncoding('utf8');
    proc.stderr.on('data', (d: string) => {
      if (stderr.length < 64_000) stderr += d;
    });
    const timer = setTimeout(() => proc.kill('SIGKILL'), 15_000);
    proc.on('error', () => resolve(false));
    proc.on('close', () => {
      clearTimeout(timer);
      resolve(parseFfmpegInfo(stderr)?.video?.codec === 'h264');
    });
  });
}

/** Request headers some channels need (the player of a browser can't send them). */
export type LiveHeaders = { userAgent?: string; referer?: string };

/**
 * An HLS master lists the same channel at several sizes; ffmpeg would take the first one.
 * Returns the address of the best (highest bandwidth) one, or the input itself.
 */
async function bestVariant(input: string, headers: LiveHeaders): Promise<string> {
  if (!/\.m3u8(\?|$)/i.test(new URL(input).pathname + new URL(input).search)) return input;
  try {
    const res = await fetch(input, {
      headers: {
        ...(headers.userAgent ? { 'User-Agent': headers.userAgent } : {}),
        ...(headers.referer ? { Referer: headers.referer } : {}),
      },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return input;
    const lines = (await res.text()).split(/\r?\n/);
    let best: { bw: number; url: string } | null = null;
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]!;
      if (!l.startsWith('#EXT-X-STREAM-INF')) continue;
      const bw = Number(/BANDWIDTH=(\d+)/.exec(l)?.[1] ?? 0);
      const uri = lines.slice(i + 1).find((x) => x.trim() && !x.startsWith('#'));
      if (uri && (!best || bw > best.bw))
        best = { bw, url: new URL(uri.trim(), res.url).toString() };
    }
    if (!best) return input;
    await assertPublicUrl(new URL(best.url));
    return best.url;
  } catch {
    return input;
  }
}

class LiveSession {
  readonly key: string;
  readonly dir: string;
  lastAccess = Date.now();
  exited = false;
  error = '';
  #proc: ChildProcess | null = null;

  constructor(key: string, dir: string) {
    this.key = key;
    this.dir = dir;
  }

  playlistFile = () => path.join(this.dir, 'index.m3u8');
  segmentFile = (n: number) => path.join(this.dir, `seg-${n}.ts`);

  async start(source: string, headers: LiveHeaders): Promise<void> {
    const input = await bestVariant(source, headers);
    const copyVideo = await isH264(input, headers);
    await encoderReady();
    const video = encoder();
    const args = [
      '-hide_banner',
      '-loglevel',
      'error',
      '-nostdin',
      '-fflags',
      '+genpts+discardcorrupt',
      '-reconnect',
      '1',
      '-reconnect_streamed',
      '1',
      '-reconnect_delay_max',
      '5',
      ...headerArgs(headers),
      '-i',
      input,
      '-map',
      '0:v:0',
      '-map',
      '0:a:0?',
      '-sn',
      '-dn',
      ...(copyVideo
        ? ['-c:v', 'copy']
        : [
            ...video.output,
            '-vf',
            `scale=-2:'trunc(min(${maxHeight()},ih)/2)*2',format=yuv420p`,
            '-force_key_frames',
            `expr:gte(t,n_forced*${SEG})`,
          ]),
      '-c:a',
      'aac',
      '-ac',
      '2',
      '-b:a',
      '128k',
      '-f',
      'hls',
      '-hls_time',
      String(SEG),
      '-hls_list_size',
      String(LIST),
      '-hls_flags',
      'delete_segments+independent_segments+temp_file',
      '-hls_segment_filename',
      path.join(this.dir, 'seg-%d.ts'),
      this.playlistFile(),
    ];
    log(`live ${this.key}: ffmpeg (${copyVideo ? 'video copied' : video.name})`);
    const proc = spawn(ffmpegPath!, args, {
      stdio: ['ignore', 'ignore', 'pipe'],
      windowsHide: true,
    });
    proc.stderr!.setEncoding('utf8');
    proc.stderr!.on('data', (d: string) => {
      if (this.error.length < 2000) this.error += d;
    });
    proc.on('error', (err) => {
      this.exited = true;
      this.error ||= err.message;
    });
    proc.on('close', (code, sig) => {
      this.exited = true;
      if (code && sig !== 'SIGKILL')
        log(`live ${this.key}: ffmpeg exited ${code}: ${this.error.trim().slice(0, 300)}`);
    });
    this.#proc = proc;
  }

  /** The playlist once it lists a couple of segments, with each name made relative to /live/. */
  async playlist(signal: AbortSignal): Promise<string> {
    const started = Date.now();
    for (;;) {
      if (signal.aborted) throw new StreamError('aborted', 499, 'Client went away');
      const text = await readFile(this.playlistFile(), 'utf8').catch(() => '');
      if ((text.match(/seg-\d+\.ts/g)?.length ?? 0) >= 2) {
        return text.replace(/^(seg-\d+\.ts)$/gm, `${this.key}/$1`);
      }
      if (this.exited)
        throw new StreamError(
          'live_failed',
          502,
          this.error.trim().slice(-200) || 'Channel stopped',
        );
      if (Date.now() - started > START_WAIT_MS)
        throw new StreamError('live_timeout', 504, 'The channel did not start in time');
      await new Promise((r) => setTimeout(r, 300));
    }
  }

  stop(): void {
    if (!this.exited) this.#proc?.kill('SIGKILL');
    this.exited = true;
  }

  async close(): Promise<void> {
    this.stop();
    await rm(this.dir, { recursive: true, force: true });
  }
}

export class LiveManager {
  readonly #sessions = new Map<string, LiveSession>();
  readonly #starting = new Map<string, Promise<LiveSession>>();
  readonly #sweeper: NodeJS.Timeout;

  constructor() {
    this.#sweeper = setInterval(() => void this.#sweep(), 10_000);
    this.#sweeper.unref();
  }

  static keyOf = (input: string) =>
    createHash('sha1').update(`live#${input}`).digest('hex').slice(0, 16);

  open(input: string, headers: LiveHeaders = {}): Promise<LiveSession> {
    if (!ffmpegPath)
      return Promise.reject(new StreamError('no_ffmpeg', 501, 'ffmpeg is not available'));
    const key = LiveManager.keyOf(input);
    const known = this.#sessions.get(key);
    if (known && !known.exited) {
      known.lastAccess = Date.now();
      return Promise.resolve(known);
    }
    let pending = this.#starting.get(key);
    if (!pending) {
      pending = (async () => {
        if (known) await known.close();
        // Make room: the channel watched longest ago stops.
        while (this.#sessions.size >= MAX_SESSIONS) {
          const oldest = [...this.#sessions.values()].sort(
            (a, b) => a.lastAccess - b.lastAccess,
          )[0]!;
          this.#sessions.delete(oldest.key);
          await oldest.close();
        }
        const dir = path.join(config.dataDir, 'live', key);
        await rm(dir, { recursive: true, force: true });
        await mkdir(dir, { recursive: true });
        const session = new LiveSession(key, dir);
        await session.start(input, headers);
        this.#sessions.set(key, session);
        return session;
      })().finally(() => this.#starting.delete(key));
      this.#starting.set(key, pending);
    }
    return pending;
  }

  /** Path of a segment ffmpeg has written (and not yet deleted). */
  segment(key: string, n: number): string {
    const session = this.#sessions.get(key);
    if (!session) throw new StreamError('not_found', 404, 'Channel not open (expired?)');
    session.lastAccess = Date.now();
    const file = session.segmentFile(n);
    if (!Number.isInteger(n) || !existsSync(file))
      throw new StreamError('not_found', 404, 'No such segment');
    return file;
  }

  async closeAll(): Promise<void> {
    clearInterval(this.#sweeper);
    const all = [...this.#sessions.values()];
    this.#sessions.clear();
    await Promise.allSettled(all.map((s) => s.close()));
  }

  async #sweep(): Promise<void> {
    const now = Date.now();
    for (const [key, s] of this.#sessions) {
      if (now - s.lastAccess > IDLE_MS) {
        this.#sessions.delete(key);
        log(`live ${key}: stopped (idle)`);
        await s.close();
      }
    }
  }
}

// ─── Is the channel on air? ───────────────────────────────────────────────────

const CHECK_KEEP_MS = 10 * 60_000;
const checked = new Map<string, { ok: boolean; at: number }>();

async function fetchBytes(
  url: string,
  headers: LiveHeaders,
  max: number,
): Promise<{ bytes: Buffer; url: string; type: string } | null> {
  await assertPublicUrl(new URL(url));
  const res = await fetch(url, {
    headers: {
      ...(headers.userAgent ? { 'User-Agent': headers.userAgent } : {}),
      ...(headers.referer ? { Referer: headers.referer } : {}),
    },
    signal: AbortSignal.timeout(9_000),
  });
  if (!res.ok || !res.body) {
    void res.body?.cancel().catch(() => {});
    return null;
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of res.body as unknown as AsyncIterable<Uint8Array>) {
    chunks.push(Buffer.from(c));
    size += c.length;
    if (size >= max) break;
  }
  void res.body.cancel().catch(() => {});
  return {
    bytes: Buffer.concat(chunks).subarray(0, max),
    url: res.url,
    type: res.headers.get('content-type') ?? '',
  };
}

const looksLikeVideo = (b: Buffer) =>
  b.length > 188 && (b[0] === 0x47 || b.subarray(4, 8).toString() === 'ftyp' || b[0] === 0x00);

/** Real video comes back from the channel's address (not an error page that says 200). */
async function checkOne(src: string, headers: LiveHeaders): Promise<boolean> {
  let first = await fetchBytes(src, headers, 64_000);
  if (!first) return false;
  const text = first.bytes.toString('utf8', 0, 64_000);
  if (!text.startsWith('#EXTM3U')) return looksLikeVideo(first.bytes);
  // A master lists variants; a playlist lists segments. Follow down to the first segment.
  for (let depth = 0; depth < 3; depth++) {
    const lines = first.bytes.toString('utf8').split(/\r?\n/);
    const uri = lines.find((l, i) => l.trim() && !l.startsWith('#') && i > 0);
    if (!uri) return false;
    const next = await fetchBytes(new URL(uri.trim(), first.url).toString(), headers, 64_000);
    if (!next) return false;
    if (!next.bytes.toString('utf8', 0, 8).startsWith('#EXTM3U')) return looksLikeVideo(next.bytes);
    first = next;
  }
  return false;
}

/** Which of these channels are on air right now (cached for a few minutes). */
export async function checkChannels(
  channels: { src: string; headers: LiveHeaders }[],
): Promise<{ src: string; ok: boolean }[]> {
  const out: { src: string; ok: boolean }[] = new Array(channels.length);
  let next = 0;
  const worker = async () => {
    while (next < channels.length) {
      const i = next++;
      const { src, headers } = channels[i]!;
      const key = `${src}|${headers.userAgent ?? ''}|${headers.referer ?? ''}`;
      const hit = checked.get(key);
      if (hit && Date.now() - hit.at < CHECK_KEEP_MS) {
        out[i] = { src, ok: hit.ok };
        continue;
      }
      const ok = await checkOne(src, headers).catch(() => false);
      checked.set(key, { ok, at: Date.now() });
      out[i] = { src, ok };
    }
  };
  await Promise.all(Array.from({ length: Math.min(8, channels.length) }, worker));
  return out;
}
