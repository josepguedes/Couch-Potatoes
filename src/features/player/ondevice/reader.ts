/**
 * Reads stretches of a file from its link and doesn't let go: a phone loses its network for a
 * moment, freezes the page when it is locked, and the links expire. Each time it goes on from
 * the last byte it got.
 */
import { mark } from '../diagnostics';
import { openLink } from './link';

/** Where the bytes come from: `url` is where `link` leads now, and is renewed when it stops working. */
export type Source = { readonly link: string; url: string; readonly total: number };

/** A connection that sends nothing for this long is dropped and opened again. */
const SILENT_MS = 10_000;

export class HttpError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** The phone is locked or without network: the time passed says nothing about the link. */
export const away = () =>
  (typeof document !== 'undefined' && document.visibilityState === 'hidden') ||
  (typeof navigator !== 'undefined' && navigator.onLine === false);

/** One connection: hands over what arrives, from byte `from` to `to`. */
async function stream(url: string, from: number, to: number, onChunk: (c: Uint8Array) => void) {
  const ctrl = new AbortController();
  let timer = setTimeout(() => ctrl.abort(new Error('silent connection')), SILENT_MS);
  try {
    const res = await fetch(url, {
      headers: { Range: `bytes=${from}-${to}` },
      signal: ctrl.signal,
    });
    if (res.status !== 206 && !(res.status === 200 && from === 0)) throw new HttpError(res.status);
    const reader = res.body!.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      clearTimeout(timer);
      timer = setTimeout(() => ctrl.abort(new Error('silent connection')), SILENT_MS);
      onChunk(value);
    }
  } finally {
    clearTimeout(timer);
    ctrl.abort();
  }
}

export type ReadOptions = {
  /** False once nobody wants the bytes any more. */
  alive?: () => boolean;
  /** How long to go on without a single byte (time locked or offline doesn't count). */
  patienceMs?: number;
  onData?: () => void;
};

/** Bytes `from`..`to` (inclusive) of the file. */
export async function readRange(
  src: Source,
  from: number,
  to: number,
  { alive = () => true, patienceMs = 60_000, onData }: ReadOptions = {},
): Promise<Uint8Array> {
  const out = new Uint8Array(to - from + 1);
  let got = 0;
  let fails = 0;
  let quietMs = 0;
  let renewed = 0;
  for (;;) {
    const begun = Date.now();
    const before = got;
    let error: unknown = new Error('the answer was cut short');
    try {
      await stream(src.url, from + got, to, (chunk) => {
        const part = chunk.subarray(0, out.length - got);
        out.set(part, got);
        got += part.length;
        onData?.();
      });
    } catch (err) {
      error = err;
    }
    if (got >= out.length) {
      if (fails) mark(`device: reading again after ${fails} failed tries`);
      return out;
    }
    if (!alive()) throw error;
    if (got > before) {
      fails = 0;
      quietMs = 0;
      renewed = 0;
    }
    fails++;
    if (fails === 1) mark(`device: reading stopped, trying again: ${String(error).slice(0, 100)}`);
    const status = error instanceof HttpError ? error.status : 0;
    // The link itself is refused: it expired. Two new ones refused too: the file is gone.
    const refused = status >= 400 && status < 500 && status !== 408 && status !== 429;
    if (refused && renewed >= 2) throw error;
    if (refused || fails % 3 === 0) {
      renewed++;
      try {
        const next = await openLink(src.link);
        if (next.total !== src.total) throw new HttpError(410);
        src.url = next.target;
      } catch (err) {
        if (err instanceof HttpError) throw err;
      }
    }
    await sleep(Math.min(5000, 300 * 2 ** (fails - 1)));
    if (!alive()) throw error;
    if (away()) quietMs = 0;
    else quietMs += Date.now() - begun;
    if (quietMs > patienceMs) throw error;
  }
}
