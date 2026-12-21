/**
 * OpenSubtitles "movie hash": the file size plus the first and last 64 KiB summed as
 * little-endian 64-bit words. Subtitle sites use it to find subtitles made for this
 * exact file (and so in sync with it). Only 128 KiB is read, however big the file.
 */
import { remoteFile } from './remote.ts';
import { withDirectUrl } from './resolve.ts';

const CHUNK = 64 * 1024;
const MASK = (1n << 64n) - 1n;

export function movieHash(size: number, head: Buffer, tail: Buffer): string {
  let hash = BigInt(size);
  for (const buf of [head, tail]) {
    const words = Math.floor(Math.min(buf.length, CHUNK) / 8);
    for (let i = 0; i < words; i++) hash = (hash + buf.readBigUInt64LE(i * 8)) & MASK;
  }
  return hash.toString(16).padStart(16, '0');
}

async function readRange(url: string, start: number, end: number, signal: AbortSignal) {
  const res = await fetch(url, { headers: { Range: `bytes=${start}-${end}` }, signal });
  if (res.status !== 206 && res.status !== 200) throw new Error(`HTTP ${res.status}`);
  const total = /\/(\d+)$/.exec(res.headers.get('content-range') ?? '')?.[1];
  // A server that ignores Range would send the whole file: read only what we need.
  const reader = res.body!.getReader();
  const parts: Buffer[] = [];
  let got = 0;
  while (got < end - start + 1) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(Buffer.from(value));
    got += value.length;
  }
  void reader.cancel().catch(() => {});
  return {
    buf: Buffer.concat(parts).subarray(0, end - start + 1),
    size: total
      ? Number(total)
      : res.status === 200
        ? Number(res.headers.get('content-length'))
        : 0,
  };
}

export type FileHash = { hash: string; size: number };

const cache = new Map<string, Promise<FileHash>>();

/** Movie hash of a file reachable over HTTP with Range support. Cached per URL. */
export function hashUrl(url: string, timeoutMs = 30_000): Promise<FileHash> {
  const hit = cache.get(url);
  if (hit) return hit;
  const p = withDirectUrl(url, async (target) => {
    // The ends of the file are already kept for ffmpeg: no second trip to the server for them.
    const kept = await remoteFile(target);
    if (kept) {
      const tail = kept.tail.subarray(kept.tail.length - CHUNK);
      return { hash: movieHash(kept.size, kept.head.subarray(0, CHUNK), tail), size: kept.size };
    }
    const signal = AbortSignal.timeout(timeoutMs);
    const head = await readRange(target, 0, CHUNK - 1, signal);
    if (!head.size || head.size < CHUNK * 2) throw new Error('Unknown or tiny file size');
    const tail = await readRange(target, head.size - CHUNK, head.size - 1, signal);
    return { hash: movieHash(head.size, head.buf, tail.buf), size: head.size };
  });
  cache.set(url, p);
  p.catch(() => cache.delete(url));
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return p;
}
