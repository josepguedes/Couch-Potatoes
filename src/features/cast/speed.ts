/**
 * How fast the line to the films is, so that the television is given a file it can keep up with.
 * A television says little about its own connection: a moment of the film itself is read.
 */
import { setMeasuredBandwidth } from '@/features/player/cache';
import { mark } from '@/features/player/diagnostics';
import { openLink } from '@/features/player/ondevice/link';

const SAMPLE_BYTES = 24 * 1024 * 1024;
const SAMPLE_MS = 3000;
/** Measured again after this long: a line is not the same all day. */
const GOOD_MS = 10 * 60_000;
let measuredAt = 0;

export async function measureSpeed(href: string): Promise<void> {
  if (measuredAt && Date.now() - measuredAt < GOOD_MS) return;
  const stop = new AbortController();
  // Never keeps the film waiting long, also when the link doesn't answer.
  const giveUp = setTimeout(() => stop.abort(), 3 * SAMPLE_MS);
  let got = 0;
  let begun = 0;
  let last = 0;
  try {
    const { target } = await openLink(href);
    const res = await fetch(target, {
      headers: { Range: `bytes=0-${SAMPLE_BYTES - 1}` },
      signal: stop.signal,
    });
    if (!res.ok || !res.body) return;
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      // Counted from the first piece: how long the link takes to answer is not its speed.
      last = performance.now();
      if (!begun) begun = last;
      else got += value.length;
      if (last - begun > SAMPLE_MS || got >= SAMPLE_BYTES) break;
    }
  } catch {
    // What had arrived still counts.
  } finally {
    clearTimeout(giveUp);
    stop.abort();
  }
  // Too little to say anything by.
  if (got < 512 * 1024 || last <= begun) return;
  const mbps = (got * 8) / 1000 / (last - begun);
  measuredAt = Date.now();
  setMeasuredBandwidth(mbps);
  mark(`television: the line gives ${Math.round(mbps)} Mbit/s`);
}
