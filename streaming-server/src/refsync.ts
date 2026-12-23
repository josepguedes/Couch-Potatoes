/**
 * Subtitle timing from a subtitle track inside the file (in sync with it by definition).
 * Pure functions with no Node dependency: the streaming server and the phone app (which has no
 * server) both use them.
 */

export type Cue = [start: number, end: number];
/** From each video time on, the delay (video time = subtitle time + offset). */
export type Part = { from: number; offset: number };

/** Line times of a WebVTT file, leaving out lines that are only sounds ("[music]", "♪"). */
export function vttCues(vtt: string): Cue[] {
  const time = (s: string) => {
    const p = s.split(':').map(Number);
    return p.length === 3 ? p[0]! * 3600 + p[1]! * 60 + p[2]! : p[0]! * 60 + p[1]!;
  };
  const cues: Cue[] = [];
  const re = /([\d:.]+) --> ([\d:.]+)[^\n]*\n([^]*?)(?:\n\n|$)/g;
  for (const m of vtt.replace(/\r/g, '').matchAll(re)) {
    const text = m[3]!.replace(/<[^>]+>/g, '').trim();
    const spoken = text
      .split('\n')
      .some((l) => !/^\s*-?\s*(\[[^\]]*\]|\([^)]*\)|♪.*)?\s*$/.test(l));
    const start = time(m[1]!);
    const end = time(m[2]!);
    if (spoken && Number.isFinite(start) && end > start) cues.push([start, end]);
  }
  return cues;
}

/** The lines of several pieces of a track (runs that overlap), once each and in order. */
export function refCuesOf(vtts: string[]): Cue[] {
  const seen = new Set<number>();
  return vtts
    .flatMap(vttCues)
    .filter(([s]) => {
      const k = Math.round(s * 100);
      return !seen.has(k) && Boolean(seen.add(k));
    })
    .sort((a, b) => a[0] - b[0]);
}

/** The least of the file's own track a delay is read from. */
export const REF_MIN_SEC = 45;
const REF_SEARCH_SEC = 60;
/** How much more the delay found must be voted for than any other a second and a half away. */
const REF_CLEAR = 1.5;
/** Lines of the track that must find a line at that delay starting and ending with them. */
const REF_MATCHED = 5;
/** How far its first and last two thirds, read on their own, may land from it. */
const REF_AGREE_SEC = 0.3;

type RefPeak = { delay: number; score: number; rival: number; matched: number };

function refPeak(cues: Cue[], ref: Cue[], from: number, to: number): RefPeak | null {
  const own = ref.filter(([s]) => s >= from && s < to);
  if (own.length < REF_MATCHED) return null;
  const theirs = cues.filter(([s]) => s > from - REF_SEARCH_SEC - 1 && s < to + REF_SEARCH_SEC + 1);
  // Votes for each delay, 10 ms apart: every pair of line starts, spread over ±0.3 s.
  const STEP = 0.01;
  const SPREAD = 30;
  const bins = new Float64Array(Math.round((2 * REF_SEARCH_SEC) / STEP) + 1);
  for (const [a] of own)
    for (const [b] of theirs) {
      const d = a - b;
      if (Math.abs(d) > REF_SEARCH_SEC) continue;
      const c = Math.round((d + REF_SEARCH_SEC) / STEP);
      for (let k = -SPREAD; k <= SPREAD; k++)
        if (c + k >= 0 && c + k < bins.length) bins[c + k]! += 1 - Math.abs(k) / SPREAD;
    }
  let best = 0;
  for (let i = 1; i < bins.length; i++) if (bins[i]! > bins[best]!) best = i;
  let rival = 0;
  for (let i = 0; i < bins.length; i++)
    if (Math.abs(i - best) > 1.5 / STEP) rival = Math.max(rival, bins[i]!);
  const delay = best * STEP - REF_SEARCH_SEC;
  const matched = own.filter(([a, z]) =>
    theirs.some(([b, y]) => Math.abs(a - b - delay) <= 0.3 && Math.abs(z - y - delay) <= 0.5),
  ).length;
  return { delay, score: bins[best]!, rival, matched };
}

/**
 * The delay of the subtitles over a stretch, from a subtitle track inside the file (in sync with
 * it by definition): the lines of both start and end together at one delay only. Far sharper than
 * the audio, and the converter writes that track's lines for the stretch it converts anyway. On an
 * episode whose subtitles were a second apart from one line to the next: right for three
 * stretches in four from 45 s of lines, never wrong; with the subtitles of other episodes of the
 * same series, never an answer (0 of about 3000).
 */
export function refDelay(cues: Cue[], ref: Cue[], from: number, to: number): number | null {
  if (to - from < REF_MIN_SEC) return null;
  const whole = refPeak(cues, ref, from, to);
  if (!whole || whole.score < REF_CLEAR * whole.rival || whole.matched < REF_MATCHED) return null;
  const third = (to - from) / 3;
  const agrees = (p: RefPeak | null) =>
    p !== null && Math.abs(p.delay - whole.delay) <= REF_AGREE_SEC;
  if (
    !agrees(refPeak(cues, ref, from, to - third)) ||
    !agrees(refPeak(cues, ref, from + third, to))
  )
    return null;
  return Math.round(whole.delay * 100) / 100;
}

/** A line pairs with the track's line that starts within this of where the delay puts it… */
const LINE_START_SEC = 1;
/** …and ends within this. */
const LINE_END_SEC = 1.2;

/**
 * The exact times of each line of the stretch, from the line of the file's own track it is:
 * downloaded subtitles are often up to a second off from one line to the next, so one delay
 * leaves some lines coming before the voice and leaving while it still speaks. Lines are paired
 * one to one, closest first (start, then end), where the delay puts them. On an episode whose
 * lines were up to 2.5 s apart from one another (28% more than 0.4 s off at the right delay):
 * 102 of 102 pairs with the right line. [start asked about, start, end].
 */
export function refLines(
  cues: Cue[],
  ref: Cue[],
  delay: number,
  from: number,
  to: number,
): [number, number, number][] {
  const own = ref.filter(([s]) => s >= from - LINE_START_SEC && s < to + LINE_START_SEC);
  const pairs: { line: number; track: number; cost: number }[] = [];
  for (const [line, [s, e]] of cues.entries()) {
    const at = s + delay;
    if (at < from || at >= to) continue;
    for (const [track, [rs, re]] of own.entries()) {
      const ds = Math.abs(rs - at);
      const de = Math.abs(re - (e + delay));
      if (ds <= LINE_START_SEC && de <= LINE_END_SEC)
        pairs.push({ line, track, cost: ds + de / 2 });
    }
  }
  pairs.sort((a, b) => a.cost - b.cost);
  const lines = new Set<number>();
  const tracks = new Set<number>();
  const out: [number, number, number][] = [];
  for (const p of pairs) {
    if (lines.has(p.line) || tracks.has(p.track)) continue;
    lines.add(p.line);
    tracks.add(p.track);
    out.push([cues[p.line]![0], own[p.track]![0], own[p.track]![1]]);
  }
  // Lines left over, often in quick exchanges: one line holding two of the track's (both
  // speakers at once) takes the start of the first and the end of the second; one whose start
  // alone matches takes that start and keeps its own length.
  for (const [line, [s, e]] of cues.entries()) {
    const at = s + delay;
    if (lines.has(line) || at < from || at >= to) continue;
    let track = -1;
    for (const [i, [rs]] of own.entries())
      if (
        !tracks.has(i) &&
        Math.abs(rs - at) <= LINE_START_SEC &&
        (track < 0 || Math.abs(rs - at) < Math.abs(own[track]![0] - at))
      )
        track = i;
    if (track < 0) continue;
    const [rs, re] = own[track]!;
    const next = own[track + 1];
    const joined =
      next !== undefined &&
      !tracks.has(track + 1) &&
      next[0] - re < 1 &&
      Math.abs(next[1] - (e + delay)) <= LINE_END_SEC &&
      Math.abs(next[1] - (e + delay)) < Math.abs(re - (e + delay));
    lines.add(line);
    tracks.add(track);
    if (joined) tracks.add(track + 1);
    out.push([s, rs, joined ? next[1] : rs + (e - s)]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

/** Slices whose delay is read on their own (each from the minute around it). */
const SLICE_SEC = 30;
const SLICE_LOOK_SEC = 60;

/**
 * The timing of a stretch from the file's own track, cuts included: the delay of each half
 * minute is read from the minute around it, the lines of each slice are paired at its own delay,
 * and where the delay changes a new part starts. A slice that cannot tell gets no lines (pairing
 * at a delay a second off put one line in eight on the wrong speech). Null when the start of the
 * stretch cannot tell.
 */
export function refAnswer(
  cues: Cue[],
  ref: Cue[],
  from: number,
  end: number,
): { offset: number; parts?: Part[]; lines: [number, number, number][] } | null {
  const first =
    refDelay(cues, ref, from, Math.min(end, from + 120)) ??
    refDelay(cues, ref, from, Math.min(end, from + SLICE_LOOK_SEC));
  if (first === null) return null;
  const lines: [number, number, number][] = [];
  const seen = new Set<number>();
  const add = (list: [number, number, number][]) => {
    for (const l of list) {
      const k = Math.round(l[0] * 100);
      if (seen.has(k)) continue;
      seen.add(k);
      lines.push(l);
    }
  };
  const parts: Part[] = [{ from, offset: first }];
  const slices: { a: number; b: number; d: number | null }[] = [];
  for (let a = from; a < end; a += SLICE_SEC) {
    const b = Math.min(end, a + SLICE_SEC);
    const look = Math.max(
      from,
      Math.min(a - (SLICE_LOOK_SEC - SLICE_SEC) / 2, end - SLICE_LOOK_SEC),
    );
    const d =
      refDelay(cues, ref, look, Math.min(end, look + SLICE_LOOK_SEC)) ??
      (a === from ? first : null);
    slices.push({ a, b, d });
  }
  // A slice whose minute mixes two delays (a cut) gets no lines: pairing quick exchanges at the
  // delay before or after the cut put lines on the speech next to theirs.
  for (const { a, b, d } of slices) {
    if (d === null) continue;
    if (Math.abs(d - parts.at(-1)!.offset) > 0.3) parts.push({ from: a, offset: d });
    add(refLines(cues, ref, d, a, b));
  }
  return {
    offset: first,
    ...(parts.length > 1 ? { parts } : {}),
    lines: lines.sort((x, y) => x[0] - y[0]),
  };
}
