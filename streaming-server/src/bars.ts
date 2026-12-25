/**
 * Black bars that are part of the picture itself: many films come as a 16:9 video with the wide
 * picture in the middle. "Zoom to fill" has to know how thick they are to get rid of them.
 */
import { spawn } from 'node:child_process';
import { ffmpegPath } from './media.ts';

/** Share of the picture that is black on each side (`x`: left and right, `y`: top and bottom). */
export type Bars = { x: number; y: number };

const W = 480;
const H = 540;
/** Brighter than this (0–255) is picture, not bar. */
const DARK = 28;
/** Up to this share of a line may be brighter (noise, compression). */
const NOISE = 0.01;
/** A frame with less picture than this says nothing: a dark scene, a fade. */
const MIN_LIT = 0.1;
/** Thinner than this is not worth it; thicker than this is not a bar. */
const MIN_BAR = 0.008;
const MAX_BAR = 0.3;

/** The bars of one frame (`W`×`H` grey), or null when it is too dark to tell. */
export function frameBars(px: Uint8Array): Bars | null {
  if (px.length < W * H) return null;
  const rows = new Uint32Array(H);
  const cols = new Uint32Array(W);
  let lit = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (px[y * W + x]! > DARK) {
        rows[y]!++;
        cols[x]!++;
        lit++;
      }
  if (lit < W * H * MIN_LIT) return null;
  const side = (lines: Uint32Array, across: number) => {
    const isBar = (i: number) => lines[i]! <= across * NOISE;
    let a = 0;
    while (a < lines.length && isBar(a)) a++;
    let b = 0;
    while (b < lines.length && isBar(lines.length - 1 - b)) b++;
    // Bars come in pairs: what only one side has is the scene being dark there.
    return Math.min(a, b) / lines.length;
  };
  return { x: side(cols, H), y: side(rows, W) };
}

/** Two scenes with bars this alike have the same bars, and not just a dark edge each. */
const ALIKE = 0.006;

/**
 * The thickest bars that two scenes share. Not every scene has to have them: some films open up
 * to the whole picture now and then (IMAX), and have bars the rest of the time.
 */
export function commonBars(frames: (Bars | null)[]): Bars | null {
  const seen = frames.filter((f): f is Bars => f !== null);
  if (seen.length < 2) return null;
  const shared = (all: number[], line: number) => {
    const thick = all.filter((v) => v >= MIN_BAR && v <= MAX_BAR).sort((p, q) => q - p);
    const i = thick.findIndex((v, n) => n + 1 < thick.length && v - thick[n + 1]! <= ALIKE);
    // One line more: the blurred one where bar and picture meet.
    return i < 0 ? 0 : thick[i]! + line;
  };
  return {
    x: shared(
      seen.map((f) => f.x),
      1 / W,
    ),
    y: shared(
      seen.map((f) => f.y),
      1 / H,
    ),
  };
}

function frameAt(input: string, at: number): Promise<Bars | null> {
  return new Promise((resolve) => {
    const proc = spawn(
      ffmpegPath!,
      // prettier-ignore
      [
        '-hide_banner', '-loglevel', 'error', '-nostdin', '-threads', '1',
        '-skip_frame', 'nokey', '-noaccurate_seek', '-ss', at.toFixed(2), '-i', input,
        '-map', '0:v:0', '-frames:v', '1', '-an', '-sn', '-dn',
        '-vf', `scale=${W}:${H}:flags=area,format=gray`, '-f', 'rawvideo', 'pipe:1',
      ],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] },
    );
    const out: Buffer[] = [];
    proc.stdout.on('data', (d: Buffer) => out.push(d));
    // Long enough to wait its turn while the video being watched needs the connection.
    const timer = setTimeout(() => proc.kill('SIGKILL'), 40_000);
    proc.on('error', () => (clearTimeout(timer), resolve(null)));
    proc.on('close', () => (clearTimeout(timer), resolve(frameBars(Buffer.concat(out)))));
  });
}

/**
 * Looks at three moments of the video at once, and at the others only if those don't settle it:
 * too dark, or bars in just one of them.
 */
export async function findBars(input: string, moments: number[]): Promise<Bars | null> {
  const look = (from: number, to?: number) =>
    Promise.all(moments.slice(from, to).map((at) => frameAt(input, at)));
  const first = await look(0, 3);
  const bars = commonBars(first);
  const unsure = first.some((f) => f && (f.x >= MIN_BAR || f.y >= MIN_BAR));
  if (bars && (bars.x || bars.y || !unsure)) return bars;
  return commonBars([...first, ...(await look(3))]);
}
