/**
 * A file on someone else's server (a debrid link) as ffmpeg reads it. A video container is
 * opened by reading its start, jumping to the index at its end, back to the start, to the end
 * again and then to the place asked for: six requests one after another, each waiting a
 * fraction of a second to a second for the first byte. Measured on a Windows PC that was about
 * 2 s to open the file and 6 s to jump into it, for every ffmpeg that touched the file
 * (codecs, conversion, subtitle sync, subtitle extraction).
 *
 * Here the start and the end of the file are fetched once, together, and kept. ffmpeg reads
 * the file from this server instead, which answers those places at once and passes everything
 * else on. Whatever can't be done this way (a server without Range, a small file, an error)
 * is read directly as before.
 */
import { randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import net from 'node:net';
import { AHEAD_BLOCKS, BlockStore, NoRange } from './blocks.ts';
import { config } from './config.ts';
import { StreamError } from './errors.ts';
import { parseRange } from './http.ts';
import { log } from './log.ts';
import { assertPublicUrl, isPrivateAddress } from './netguard.ts';

/**
 * The container header and track list are at the start (about 30 KB), the seek index near the
 * end (about 50 KB to 500 KB). More than that only makes the first read slower: 3 MB took 2 s
 * to fetch where 1.25 MB took under 1 s.
 */
export const HEAD_BYTES = 256 * 1024;
export const TAIL_BYTES = 1024 * 1024;
const MAX_FILES = 8;
/** Addresses ffmpeg may still be reading from, also after their file was forgotten. */
const MAX_SERVED = 32;
/** After a failure the file is read directly for this long, instead of trying again each time. */
const RETRY_AFTER_MS = 60_000;

export type Remote = {
  id: string;
  target: string;
  size: number;
  type: string;
  head: Buffer;
  tail: Buffer;
  /** Where in the file `tail` begins. */
  tailStart: number;
};

/** By address, oldest first. */
const files = new Map<string, Promise<Remote | null>>();
const byId = new Map<string, Remote>();
const failedUntil = new Map<string, number>();
/** What was read of them, shared by all their readers. */
const store = new BlockStore();

const localHost = config.host === '0.0.0.0' || config.host === '::' ? '127.0.0.1' : config.host;
const localBase = `http://${localHost.includes(':') ? `[${localHost}]` : localHost}:${config.port}`;

type Part = { buf: Buffer; start: number; end: number; size: number; type: string };

/** One range of the file, or null when the server doesn't answer it as a range. */
async function readRange(target: string, range: string, signal: AbortSignal): Promise<Part | null> {
  const res = await fetch(target, { headers: { Range: range }, redirect: 'manual', signal });
  const m = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(res.headers.get('content-range') ?? '');
  if (res.status !== 206 || !res.body || !m) {
    void res.body?.cancel().catch(() => {});
    return null;
  }
  const [start, end, size] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const wanted = end - start + 1;
  const reader = res.body.getReader();
  const parts: Buffer[] = [];
  let got = 0;
  while (got < wanted) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(Buffer.from(value));
    got += value.length;
  }
  void reader.cancel().catch(() => {});
  if (got < wanted) return null;
  return {
    buf: Buffer.concat(parts).subarray(0, wanted),
    start,
    end,
    size,
    type: res.headers.get('content-type') ?? 'application/octet-stream',
  };
}

async function load(target: string, check: typeof assertPublicUrl): Promise<Remote | null> {
  await check(new URL(target));
  const started = Date.now();
  const signal = AbortSignal.timeout(20_000);
  // Both places at once: the end is asked for as "the last N bytes", so the size isn't needed.
  const [head, suffix] = await Promise.all([
    readRange(target, `bytes=0-${HEAD_BYTES - 1}`, signal),
    readRange(target, `bytes=-${TAIL_BYTES}`, signal).catch(() => null),
  ]);
  if (!head || head.start !== 0 || head.size <= HEAD_BYTES + TAIL_BYTES) return null;
  const size = head.size;
  let tail = suffix && suffix.size === size && suffix.end === size - 1 ? suffix : null;
  // A server that doesn't know "the last N bytes": ask for them by position.
  tail ??= await readRange(target, `bytes=${size - TAIL_BYTES}-${size - 1}`, signal);
  if (!tail || tail.size !== size || tail.end !== size - 1) return null;
  const remote: Remote = {
    id: randomBytes(16).toString('hex'),
    target,
    size,
    type: head.type,
    head: head.buf,
    tail: tail.buf,
    tailStart: tail.start,
  };
  byId.set(remote.id, remote);
  while (byId.size > MAX_SERVED) byId.delete(byId.keys().next().value!);
  log(`remote ${remote.id.slice(0, 8)}: ${size} bytes, ends read in ${Date.now() - started} ms`);
  return remote;
}

/**
 * Forgets what was kept of this address (its link may have expired): the next read keeps the
 * ends again. A reader already going through the old copy (the video being converted) is NOT
 * cut off: its address stays served until it is old, or its server says the link has expired.
 */
export function forgetRemote(target: string): void {
  files.delete(target);
}

/**
 * The kept start and end of the file at `target`, read once however many ask at the same time.
 * Null when the file can't be handled this way: read it directly then.
 */
export function remoteFile(target: string, check = assertPublicUrl): Promise<Remote | null> {
  if (!config.remoteCache) return Promise.resolve(null);
  const wait = failedUntil.get(target);
  if (wait && Date.now() < wait) return Promise.resolve(null);
  let p = files.get(target);
  if (!p) {
    p = load(target, check)
      .catch(() => null)
      .then((r) => {
        if (!r) {
          files.delete(target);
          failedUntil.set(target, Date.now() + RETRY_AFTER_MS);
          if (failedUntil.size > 200) failedUntil.delete(failedUntil.keys().next().value!);
        }
        return r;
      });
    files.set(target, p);
    while (files.size > MAX_FILES) forgetRemote(files.keys().next().value!);
  }
  return p;
}

function isLocal(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, '').toLowerCase();
  return (
    h === 'localhost' || h.endsWith('.localhost') || (net.isIP(h) !== 0 && isPrivateAddress(h))
  );
}

/**
 * The address ffmpeg should read `target` from: this server's copy of the file's ends when it
 * can have one, else `target` itself. Never fails.
 */
export async function localUrl(
  target: string,
  /** `true`: subtitle sync. `'low'`: subtitle extraction, which also makes way for the sync. */
  background: boolean | 'low' = false,
): Promise<string> {
  let url: URL;
  try {
    url = new URL(target);
  } catch {
    return target;
  }
  // Our own streams (torrents) are already on this computer.
  if (!/^https?:$/.test(url.protocol) || isLocal(url.hostname)) return target;
  const remote = await remoteFile(target);
  return remote
    ? `${localBase}/remote/${remote.id}${background === 'low' ? '?bg=2' : background ? '?bg=1' : ''}`
    : target;
}

/**
 * What the link gives this computer is small (a few MB/s) and everything reading from it shares
 * it. What is being watched comes first: while a video is being read and is running low,
 * readers marked as background (subtitle sync, subtitle extraction) share `BACKGROUND_BPS`;
 * when it has plenty buffered, or nothing is being watched, they take what they can.
 */
const BACKGROUND_BPS = 2 * 1024 * 1024;
/** While the video being watched has plenty buffered: the background gets what the line gives. */
const BACKGROUND_FREE_BPS = 8 * 1024 * 1024;
let watching = 0;
let backgroundFree = 0;
let needsTheLine: () => boolean = () => false;
/** Tells this file whether the video being watched is running low (set by the converter). */
export const setPlaybackProbe = (probe: () => boolean) => void (needsTheLine = probe);
/** Readers marked as background that are reading right now (subtitle sync, extraction). */
let backgroundActive = 0;
/**
 * While a background reader is working and the video has plenty buffered, the conversion of the
 * video (which reads the file at twice its speed, for the whole film) leaves it room: playing
 * needs about 1 MB/s, so the conversion takes 1.5 and the rest goes to the reader.
 */
const VIDEO_SHARED_BPS = 1.5 * 1024 * 1024;
let videoFree = 0;
async function videoTurn(bytes: number): Promise<void> {
  if (backgroundActive === 0 || needsTheLine()) return;
  const at = Math.max(Date.now(), videoFree);
  videoFree = at + (bytes / VIDEO_SHARED_BPS) * 1000;
  const wait = at - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
}
/** Subtitle sync reading right now: someone may be waiting for its answer. */
let syncActive = 0;
/** The longest one piece of an extraction waits for the sync, so it never stops altogether. */
const LOW_WAIT_MS = 5000;
/** The extraction goes through the whole file, for nobody in a hurry: the sync goes first. */
async function lowTurn(gone: AbortSignal): Promise<void> {
  const until = Date.now() + LOW_WAIT_MS;
  while (syncActive > 0 && Date.now() < until && !gone.aborted)
    await new Promise((r) => setTimeout(r, 200));
}
/**
 * A video the player reads by itself, straight from its address, is not seen here: the player
 * says when it runs short. Forgotten after a moment, in case the player goes without a word.
 */
const SHORT_FOR_MS = 8000;
let shortUntil = 0;
export const setPlayerShort = (short: boolean) =>
  void (shortUntil = short ? Date.now() + SHORT_FOR_MS : 0);
async function backgroundTurn(bytes: number): Promise<void> {
  // At most a few seconds a piece, so on a source that is always short it still gets somewhere.
  const until = Date.now() + SHORT_FOR_MS;
  while (Date.now() < Math.min(shortUntil, until)) await new Promise((r) => setTimeout(r, 200));
  if (watching === 0) return;
  const rate = needsTheLine() ? BACKGROUND_BPS : BACKGROUND_FREE_BPS;
  const at = Math.max(Date.now(), backgroundFree);
  backgroundFree = at + (bytes / rate) * 1000;
  const wait = at - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
}

/** Waits until `res` can take more, or is gone. */
const drained = (res: ServerResponse) =>
  new Promise<void>((resolve) => {
    // Each wait takes its listeners away again, or a long answer piles them up.
    const done = () => {
      res.off('drain', done);
      res.off('close', done);
      resolve();
    };
    res.once('drain', done);
    res.once('close', done);
  });

async function send(res: ServerResponse, buf: Buffer): Promise<void> {
  if (!res.write(buf)) await drained(res);
}

/** `GET /remote/<id>`: the file, from the kept ends where it can and from its server elsewhere. */
export async function serveRemote(
  req: IncomingMessage,
  res: ServerResponse,
  id: string,
  /** The video being watched, not ffmpeg: it goes first. */
  player = false,
): Promise<void> {
  const remote = byId.get(id);
  if (!remote) throw new StreamError('not_found', 404, 'Unknown file (expired?)');
  const range = parseRange(req.headers.range, remote.size);
  const start = range?.start ?? 0;
  const end = range?.end ?? remote.size - 1;
  const headers: Record<string, string | number> = {
    'Content-Type': remote.type,
    'Accept-Ranges': 'bytes',
    'Content-Length': end - start + 1,
    'Cache-Control': 'no-store',
  };
  if (range) headers['Content-Range'] = `bytes ${start}-${end}/${remote.size}`;
  res.writeHead(range ? 206 : 200, headers);
  if (req.method === 'HEAD') return void res.end();

  let pos = start;
  if (pos < remote.head.length) {
    const to = Math.min(end, remote.head.length - 1);
    await send(res, remote.head.subarray(pos, to + 1));
    pos = to + 1;
  }
  if (pos <= end && pos >= remote.tailStart) {
    await send(res, remote.tail.subarray(pos - remote.tailStart, end - remote.tailStart + 1));
    pos = end + 1;
  }
  if (pos > end) return void res.end();

  // The rest from the file's own server, until ffmpeg stops asking.
  const ctrl = new AbortController();
  res.once('close', () => ctrl.abort());
  try {
    const low = /[?&]bg=2\b/.test(req.url ?? '');
    const background = low || /[?&]bg=1\b/.test(req.url ?? '');
    if (background && !low) syncActive++;
    if (background) backgroundActive++;
    else watching++;
    try {
      const turn = async (bytes: number) => {
        if (low) await lowTurn(ctrl.signal);
        if (background) await backgroundTurn(bytes);
        else if (!player) await videoTurn(bytes);
      };
      for await (const chunk of store.read(
        remote,
        pos,
        end,
        ctrl.signal,
        turn,
        player ? AHEAD_BLOCKS : undefined,
      )) {
        await send(res, chunk);
        if (res.destroyed) break;
      }
      res.end();
    } finally {
      if (background && !low) syncActive--;
      if (background) backgroundActive--;
      else watching--;
    }
  } catch (err) {
    // The link no longer works: drop what was kept, so the next read starts afresh.
    if (err instanceof NoRange) forgetRemote(remote.target);
    // ffmpeg closes connections all the time (it reads a little, then jumps): that's normal.
    if (!ctrl.signal.aborted && !(err instanceof NoRange))
      log(`remote ${id.slice(0, 8)}: ${String(err)}`);
    res.destroy();
  }
}
