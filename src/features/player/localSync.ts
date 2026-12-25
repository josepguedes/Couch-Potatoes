import type { Timing } from './subtitles';

/**
 * A subtitle made for another cut of the film (an ad break, a recap, a longer opening) is late
 * by one amount in one place and by another further on. The delay is therefore measured where
 * the viewer is, a stretch of this many seconds at a time; the server says where in the stretch
 * a delay starts when it changes there.
 */
export const STRETCH_SEC = 120;
/** A difference smaller than this is the same delay. */
const SAME_SEC = 0.6;

/** A delay that holds from video time `from` on (measured in stretch `stretch`). */
export type Measured = { stretch: number; from: number; offset: number };

export const stretchOf = (videoTime: number): number => Math.floor(videoTime / STRETCH_SEC);

type Answer = { offset: number; parts?: { from: number; offset: number }[] };

/**
 * What one measurement says, as delays from video times on: its parts when the delay changes
 * in the stretch, else the one delay, from a little before where the viewer was.
 */
export function measuredFrom(answer: Answer, at: number): Measured[] {
  const round = (o: number) => (Math.abs(o) < 0.05 ? 0 : o);
  const points = answer.parts?.length
    ? answer.parts
    : [{ from: Math.max(0, at - 15), offset: answer.offset }];
  return points.map((p) => ({ stretch: stretchOf(at), from: p.from, offset: round(p.offset) }));
}

/** Measurements replaced by newer ones from the same stretch. */
export function addMeasured(list: Measured[], added: Measured[]): Measured[] {
  const stretches = new Set(added.map((m) => m.stretch));
  return [...list.filter((m) => !stretches.has(m.stretch)), ...added];
}

/**
 * The timing measured first, with the delays measured later in the film on top: each holds
 * from where it was measured until the next. Delays that agree are one.
 */
export function withMeasured(base: Timing, measured: Measured[]): Timing {
  if (!measured.length) return base;
  const first = base.parts?.length ? base.parts : [{ from: 0, offset: base.offset }];
  const points = [
    ...first.filter((p) => !measured.some((m) => Math.abs(m.from - p.from) < STRETCH_SEC / 2)),
    ...measured.map(({ from, offset }) => ({ from, offset })),
  ].sort((a, b) => a.from - b.from);
  const parts: { from: number; offset: number }[] = [];
  for (const p of points) {
    const last = parts.at(-1);
    if (last && Math.abs(last.offset - p.offset) <= SAME_SEC) continue;
    parts.push(p);
  }
  if (parts[0] && parts[0].from > 0) parts[0] = { ...parts[0], from: 0 };
  if (parts.length <= 1) {
    const offset = parts[0]?.offset ?? base.offset;
    return offset === base.offset && !base.parts?.length ? base : { scale: base.scale, offset };
  }
  return { scale: base.scale, offset: parts[0]!.offset, parts };
}

/** The delay a timing uses at a video time. */
export const offsetAt = (timing: Timing, videoTime: number): number =>
  timing.parts?.findLast((p) => p.from <= videoTime)?.offset ?? timing.offset;

/**
 * The timing in use: the first answer with what was measured later on top, or only what was
 * measured where the viewer has been when the first answer could not tell.
 */
export function timingFrom(first: Timing | null, measured: Measured[]): Timing | null {
  if (first) return withMeasured(first, measured);
  if (!measured.length) return null;
  const earliest = [...measured].sort((a, b) => a.from - b.from)[0]!;
  return withMeasured({ scale: 1, offset: earliest.offset }, measured);
}

/** Lines further apart than this may have others in between that were not timed. */
const GAP_SEC = 40;

/**
 * Up to which video time the lines from `time` on are timed exactly (from a track inside the
 * file), or null when those around `time` are not. `lines` are [start, end] in video time.
 */
export function timedUntil(lines: Iterable<[number, number]>, time: number): number | null {
  let until: number | null = null;
  for (const [start, end] of [...lines].sort((a, b) => a[0] - b[0])) {
    if (end < time - GAP_SEC) continue;
    if (start > (until ?? time) + GAP_SEC) break;
    until = Math.max(until ?? 0, end);
  }
  return until;
}
