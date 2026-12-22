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
import { Readable } from 'node:stream';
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
export async function localUrl(target: string, background = false): Promise<string> {
  let url: URL;
  try {
    url = new URL(target);
  } catch {
    return target;
  }
  // Our own streams (torrents) are already on this computer.
  if (!/^https?:$/.test(url.protocol) || isLocal(url.hostname)) return target;
  const remote = await remoteFile(target);
  return remote ? `${localBase}/remote/${remote.id}${background ? '?bg=1' : ''}` : target;
}

/**
 * What the link gives this computer is small (a few MB/s) and everything reading from it shares
 * it. What is being watched comes first: while a video is being read, readers marked as
 * background (subtitle sync, subtitle extraction) share `BACKGROUND_BPS`, and get everything
 * when nothing is being watched.
 */
const BACKGROUND_BPS = 1024 * 1024;
let watching = 0;
let backgroundFree = 0;
async function backgroundTurn(bytes: number): Promise<void> {
  if (watching === 0) return;
  const at = Math.max(Date.now(), backgroundFree);
  backgroundFree = at + (bytes / BACKGROUND_BPS) * 1000;
  const wait = at - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
}

/** Waits until `res` can take more, or is gone. */
const drained = (res: ServerResponse) =>
  new Promise<void>((resolve) => {
    res.once('drain', resolve);
    res.once('close', resolve);
  });

async function send(res: ServerResponse, buf: Buffer): Promise<void> {
  if (!res.write(buf)) await drained(res);
}

/** `GET /remote/<id>`: the file, from the kept ends where it can and from its server elsewhere. */
export async function serveRemote(
  req: IncomingMessage,
  res: ServerResponse,
  id: string,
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
    const up = await fetch(remote.target, {
      headers: { Range: `bytes=${pos}-${end}` },
      redirect: 'manual',
      signal: ctrl.signal,
    });
    if (up.status !== 206 || !up.body) {
      // The link no longer works: drop what was kept, so the next read starts afresh.
      void up.body?.cancel().catch(() => {});
      forgetRemote(remote.target);
      return void res.destroy();
    }
    const background = /[?&]bg=1\b/.test(req.url ?? '');
    if (!background) watching++;
    try {
      for await (const chunk of Readable.fromWeb(up.body) as AsyncIterable<Buffer>) {
        if (background) await backgroundTurn(chunk.length);
        await send(res, chunk);
        if (res.destroyed) break;
      }
      res.end();
    } finally {
      if (!background) watching--;
    }
  } catch (err) {
    // ffmpeg closes connections all the time (it reads a little, then jumps): that's normal.
    if (!ctrl.signal.aborted) log(`remote ${id.slice(0, 8)}: ${String(err)}`);
    res.destroy();
  }
}
