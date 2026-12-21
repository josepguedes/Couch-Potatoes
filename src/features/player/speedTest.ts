/**
 * Measures this connection, so the source chosen suits it: downloads our own test file for
 * a few seconds and counts what arrived. Without it we'd only have the browser's rough guess.
 */
import { setMeasuredBandwidth } from './cache';

const URL = '/speedtest.bin';
const MAX_MS = 4000;
const AGAIN_MS = 30 * 60 * 1000;

let last = 0;
let running: Promise<void> | null = null;

/** Mbit/s from bytes received in a time; null when there's too little to say. */
export function mbpsFrom(bytes: number, ms: number): number | null {
  if (bytes < 100_000 || ms <= 0) return null;
  return (bytes * 8) / (ms * 1000);
}

async function measure(): Promise<void> {
  const ctrl = new AbortController();
  const stop = setTimeout(() => ctrl.abort(), MAX_MS + 3000);
  let bytes = 0;
  let start = 0;
  let end = 0;
  try {
    const res = await fetch(`${URL}?t=${Date.now()}`, { cache: 'no-store', signal: ctrl.signal });
    const reader = res.ok ? res.body?.getReader() : null;
    if (!reader) return;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      // The clock starts at the first data, so the server's answering time doesn't count.
      if (!start) start = performance.now();
      else bytes += value.byteLength;
      end = performance.now();
      if (end - start > MAX_MS) break;
    }
    void reader.cancel().catch(() => {});
  } catch {
    // offline or cut off: use what arrived
  } finally {
    clearTimeout(stop);
  }
  const mbps = mbpsFrom(bytes, end - start);
  if (mbps === null) return;
  setMeasuredBandwidth(mbps);
  last = Date.now();
}

/** Measures again if the last measure is old (or `force`). Never throws. */
export function testSpeed(force = false): Promise<void> {
  if (running) return running;
  // Served from this computer (development), the figure would be the disk, not the net.
  if (['localhost', '127.0.0.1'].includes(window.location.hostname)) return Promise.resolve();
  if (!force && Date.now() - last < AGAIN_MS) return Promise.resolve();
  running = measure().finally(() => {
    running = null;
  });
  return running;
}
