/**
 * Lining subtitles up with the speech in the film's audio: the measuring itself, from raw audio
 * and line times. The streaming server of the desktop app measures the same way (its sync.ts);
 * this copy is the phone's own, so that neither changes the other.
 */
import type { Cue, Part } from '../../../../streaming-server/src/refsync';

let say: (line: string) => void = () => {};
/** Where the measurements are written down. */
export const logFitsTo = (log: (line: string) => void): void => {
  say = log;
};

/** Frames per second of the speech / subtitle signals (10 ms resolution). */
export const RATE = 100;

const FILM = 24000 / 1001;
/** Speeds to try: as-is and the usual frame-rate conversions (subtitle fps → video fps). */
export const SCALES = [1, FILM / 25, 25 / FILM, 24 / 25, 25 / 24, FILM / 24, 24 / FILM];

export type SyncResult = {
  /** Video time = subtitle time × scale + offset. */
  scale: number;
  offset: number;
  /** Share of the clips that agree with this answer (0–1). */
  confidence: number;
  /** Clips that had speech and were used. */
  windows: number;
  /** Clips that agree on the best other answer (more than a second away). */
  rival?: number;
  /** The delay changes along the film (a cut, a longer recap): from each video time on. */
  parts?: Part[];
  /**
   * The subtitles asked about fit nowhere, and this one of the other files offered fits: the
   * timing is that file's (often the asked one belongs to another episode).
   */
  alternative?: number;
  /** Exact times of lines of the stretch, from the file's own track (see `refLines`). */
  lines?: [number, number, number][];
};

/**
 * Another subtitle file that fits the audio when the one asked about does not: only the full
 * fit counts (four windows agreeing, twice any other delay), as measured another episode's
 * subtitles never got there.
 */
export function alternativeFit(
  pcm: Uint8Array,
  startSec: number,
  alternatives: Cue[][],
  durationSec: number,
): SyncResult | null {
  for (const [i, cues] of alternatives.entries()) {
    const fit = quickAlign(pcm, startSec, cues, durationSec, QUICK_SEARCH_SEC);
    if (fit) {
      say(
        `sync: the subtitles asked about fit nowhere, file ${i + 1} of the others does: ${fit.offset.toFixed(2)} s`,
      );
      return { ...fit, alternative: i };
    }
  }
  return null;
}

// ─── Signals ──────────────────────────────────────────────────────────────────

/** 1 where a subtitle line is on screen, 0 elsewhere, in video time at this speed. */
export function subtitleSignal(cues: Cue[], scale: number, lengthSec: number): Float64Array {
  const sig = new Float64Array(Math.ceil(lengthSec * RATE));
  for (const [s, e] of cues) {
    const a = Math.max(0, Math.floor(s * scale * RATE));
    const b = Math.min(sig.length, Math.ceil(e * scale * RATE));
    for (let i = a; i < b; i++) sig[i] = 1;
  }
  return sig;
}

/** Second-order filter (RBJ cookbook), run over a signal. */
function biquad(
  sig: Float64Array,
  kind: 'hp' | 'lp',
  hz: number,
  sampleRate: number,
): Float64Array {
  const w = (2 * Math.PI * hz) / sampleRate;
  const alpha = Math.sin(w) / (2 * Math.SQRT1_2);
  const c = Math.cos(w);
  const b0 = kind === 'hp' ? (1 + c) / 2 : (1 - c) / 2;
  const b1 = kind === 'hp' ? -(1 + c) : 1 - c;
  const a0 = 1 + alpha;
  const a1 = (-2 * c) / a0;
  const a2 = (1 - alpha) / a0;
  const out = new Float64Array(sig.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < sig.length; i++) {
    const x = sig[i]!;
    const y = (b0 * x + b1 * x1 + b0 * x2) / a0 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    out[i] = y;
  }
  return out;
}

/** From this score up a frame counts as somebody talking (see `speechFromPcm`). */
export const VOICED = 0.7;

/** The frames of a speech signal that are clearly voice, as 0 / 1. */
export const voiced = (speech: Float64Array): Float64Array =>
  speech.map((v) => (v > VOICED ? 1 : 0));

/**
 * How much each 10 ms frame sounds like somebody talking, from 8 kHz mono 16-bit PCM (already
 * band-passed to the voice range). Loudness alone cannot tell dialogue from music and effects,
 * which in many episodes are as loud as the voices, so a frame has to be both louder than the
 * rest of the clip and *voiced*: a steady pitch between 80 and 400 Hz, the vibration of vocal
 * cords. Measured on an episode with its true subtitles, loudness alone put 4 of 12 clips
 * tens of seconds off; this puts every clip within 0.4 s.
 */
export function speechFromPcm(pcm: Uint8Array): Float64Array {
  const hop = 8000 / RATE;
  const n = Math.floor(pcm.length / 2 / hop);
  if (!n) return new Float64Array(0);
  const samples = new Float64Array(n * hop);
  const view = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(i * 2, true) / 32768;
  // The core of the voice band, where pitch shows best.
  const band = biquad(biquad(biquad(samples, 'hp', 300, 8000), 'lp', 3400, 8000), 'lp', 3400, 8000);

  const loud = new Float64Array(n);
  for (let f = 0; f < n; f++) {
    let sum = 0;
    for (let i = 0; i < hop; i++) sum += band[f * hop + i]! ** 2;
    loud[f] = 10 * Math.log10(sum / hop + 1e-12);
  }
  const sorted = Float64Array.from(loud).sort();
  // Flat: silence or constant noise.
  if (sorted[Math.floor(n * 0.95)]! - sorted[Math.floor(n * 0.2)]! < 6) return new Float64Array(n);
  let mean = 0;
  for (const v of loud) mean += v;
  mean /= n;
  let variance = 0;
  for (const v of loud) variance += (v - mean) ** 2;
  const spread = Math.sqrt(variance / n) || 1;

  const window = 3 * hop; // 30 ms
  const speech = new Float64Array(n);
  for (let f = 0; f < n; f++) {
    const a = f * hop;
    const louder = (loud[f]! - mean) / spread + 1;
    if (louder <= 0 || a + window + 100 > band.length) continue;
    let e0 = 0;
    for (let i = 0; i < window; i += 2) e0 += band[a + i]! ** 2;
    if (e0 < 1e-9) continue;
    let best = 0;
    for (let lag = 20; lag <= 100; lag++) {
      let c = 0;
      let e1 = 0;
      for (let i = 0; i < window; i += 2) {
        c += band[a + i]! * band[a + i + lag]!;
        e1 += band[a + i + lag]! ** 2;
      }
      const r = c / Math.sqrt(e0 * e1 + 1e-12);
      if (r > best) best = r;
    }
    speech[f] = best * louder;
  }
  return speech;
}

// ─── Cross-correlation (FFT) ──────────────────────────────────────────────────

function fft(re: Float64Array, im: Float64Array, invert: boolean): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j]!, re[i]!];
      [im[i], im[j]] = [im[j]!, im[i]!];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((invert ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k;
        const b = a + len / 2;
        const xr = re[b]! * cr - im[b]! * ci;
        const xi = re[b]! * ci + im[b]! * cr;
        re[b] = re[a]! - xr;
        im[b] = im[a]! - xi;
        re[a] = re[a]! + xr;
        im[a] = im[a]! + xi;
        const t = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = t;
      }
    }
  }
  if (invert) {
    for (let i = 0; i < n; i++) {
      re[i] = re[i]! / n;
      im[i] = im[i]! / n;
    }
  }
}

const centred = (x: Float64Array) => {
  let m = 0;
  for (const v of x) m += v;
  m /= x.length || 1;
  return x.map((v) => v - m);
};

/**
 * Where `a` (short) fits best inside `b` (long): the lag k maximising Σ a[i]·b[i+k],
 * and how clearly it beats the next best lag more than a second away.
 */
export function bestLag(a: Float64Array, b: Float64Array): { lag: number; clarity: number } {
  if (a.length > b.length || !a.length) return { lag: 0, clarity: 0 };
  let n = 1;
  while (n < a.length + b.length) n <<= 1;
  const ar = new Float64Array(n);
  const ai = new Float64Array(n);
  const br = new Float64Array(n);
  const bi = new Float64Array(n);
  ar.set(centred(a));
  br.set(centred(b));
  fft(ar, ai, false);
  fft(br, bi, false);
  // conj(A) · B
  for (let i = 0; i < n; i++) {
    const r = ar[i]! * br[i]! + ai[i]! * bi[i]!;
    const im = ar[i]! * bi[i]! - ai[i]! * br[i]!;
    ar[i] = r;
    ai[i] = im;
  }
  fft(ar, ai, true);
  const lags = b.length - a.length + 1;
  let lag = 0;
  for (let k = 1; k < lags; k++) if (ar[k]! > ar[lag]!) lag = k;
  let second = -Infinity;
  for (let k = 0; k < lags; k++) if (Math.abs(k - lag) > RATE && ar[k]! > second) second = ar[k]!;
  const peak = ar[lag]!;
  const clarity = peak <= 0 ? 0 : second <= 0 ? 2 : peak / second;
  return { lag, clarity };
}

/**
 * Frames `from` to `to` of a signal, with silence before its start. A window near the start of
 * the film must be able to look before 0: cutting the search there left the first window of
 * every film unable to see subtitles that come early.
 */
export function framesFrom(sig: Float64Array, from: number, to: number): Float64Array {
  const end = Math.min(to, sig.length);
  if (from >= 0) return sig.subarray(from, end);
  const out = new Float64Array(Math.max(0, end - from));
  out.set(sig.subarray(0, Math.max(0, end)), -from);
  return out;
}

// ─── Onsets ───────────────────────────────────────────────────────────────────
// Subtitles stay up after a line ends (reading time), so matching whole blocks leans
// early. What viewers notice is the line *appearing* when the person *starts* talking:
// the final fit lines up starts with starts.

const ONSET_SPREAD = 10; // ±0.1 s

/**
 * Lines are timed to appear a little before the first sound of the voice, and voice detection
 * hears a voice a little after it starts. Measured on an episode with its own true subtitles:
 * lined up start to start, the lines came out 0.7 s late (0.3 s late with 0.4 taken back). Taking
 * back 0.6 leaves them about 0.1 s late: a line a little late is far less noticeable than one
 * before the voice, so the last bit is left as a margin.
 */
export const ONSET_BIAS_SEC = 0.6;

/** Soft bumps where a signal switches on. */
export function onsets(sig: Float64Array): Float64Array {
  const out = new Float64Array(sig.length);
  for (let i = 0; i < sig.length; i++) {
    if (sig[i]! > 0 && (i === 0 || sig[i - 1] === 0)) {
      for (let d = -ONSET_SPREAD; d <= ONSET_SPREAD; d++) {
        const j = i + d;
        if (j >= 0 && j < out.length)
          out[j] = Math.max(out[j]!, 1 - Math.abs(d) / (ONSET_SPREAD + 1));
      }
    }
  }
  return out;
}

/**
 * Where people start talking: how sharply the speech score rises over 0.2 s, frame by frame.
 * Dialogue fills most of an episode, so "someone is talking" is true almost everywhere and
 * matches a stretch of the subtitles at many delays; the moments a voice comes in do not.
 * Measured on two episodes with their true subtitles: one-minute clips matched on "talking or
 * not" found the right delay in 4 of 13 clips of one of them, matched on starts in 10 of 13
 * and 11 of 11, always within 0.1 s of each other.
 */
export function speechRises(speech: Float64Array): Float64Array {
  const smooth = new Float64Array(speech.length);
  let s = 0;
  for (let i = 0; i < speech.length; i++) {
    s = s * 0.7 + speech[i]! * 0.3;
    smooth[i] = s;
  }
  const rise = RATE / 5;
  const out = new Float64Array(speech.length);
  for (let i = rise; i < speech.length; i++) out[i] = Math.max(0, smooth[i]! - smooth[i - rise]!);
  return out;
}

/** Soft bumps (±0.3 s) where subtitle lines appear, in video time at this speed. */
export function lineStarts(cues: Cue[], scale: number, lengthSec: number): Float64Array {
  const sig = new Float64Array(Math.ceil(lengthSec * RATE));
  for (const [s] of cues) {
    const at = Math.round(s * scale * RATE);
    for (let d = -30; d <= 30; d++) {
      const i = at + d;
      if (i >= 0 && i < sig.length) sig[i]! += Math.exp(-(d * d) / 200);
    }
  }
  return sig;
}

/** Best lag of `a` in `b` among lags [from, to] (plain sum, small ranges only). */
function bestLagIn(a: Float64Array, b: Float64Array, from: number, to: number): number | null {
  let best: number | null = null;
  let bestSum = 0;
  for (let k = Math.max(0, from); k <= Math.min(to, b.length - a.length); k++) {
    let sum = 0;
    for (let i = 0; i < a.length; i++) sum += a[i]! * b[i + k]!;
    if (sum > bestSum) [best, bestSum] = [k, sum];
  }
  return best;
}

// ─── Fitting ──────────────────────────────────────────────────────────────────

export type SpeechWindow = { start: number; speech: Float64Array };

/** How far the subtitles may be off at a clip: delay plus drift over a long film. */
export const SEARCH_SEC = 330;
/** Clips agreeing within this many seconds count as the same answer. */
const AGREE_SEC = 0.25;
const MIN_CLARITY = 1.08;

/** Best speed and delay for these clips (null when they don't agree on anything). */
export function alignWindows(
  windows: SpeechWindow[],
  cues: Cue[],
  durationSec: number,
  /** How far the subtitles may be off: a first estimate near the start can look closer. */
  searchSec = SEARCH_SEC,
  scales: number[] = SCALES,
  /** Clips that must agree (one is enough for a rough first estimate). */
  minAgree = 2,
): SyncResult | null {
  const usable = windows.filter((w) => w.speech.some((v) => v > 0));
  if (usable.length < minAgree || cues.length < 10) return null;
  const lastCue = Math.max(...cues.map((c) => c[1]));
  const length = Math.max(durationSec, lastCue * 1.1) + searchSec + 10;

  // Matched where voices come in against where lines appear (see `speechRises`).
  const rises = new Map(usable.map((w) => [w, speechRises(w.speech)]));
  let best: (SyncResult & { score: number }) | null = null;
  for (const scale of scales) {
    const sig = lineStarts(cues, scale, length);
    const found: { offset: number; weight: number }[] = [];
    for (const w of usable) {
      const from = Math.floor((w.start - searchSec) * RATE);
      const to = Math.ceil((w.start + searchSec) * RATE) + w.speech.length;
      const seg = framesFrom(sig, from, to);
      if (!seg.some((v) => v > 0)) continue;
      const { lag, clarity } = bestLag(rises.get(w)!, seg);
      if (clarity < MIN_CLARITY) continue;
      // The clip at video time w.start matches the subtitles placed at (from + lag).
      found.push({ offset: w.start - (from + lag) / RATE, weight: Math.min(clarity - 1, 1) });
    }
    // The delay most clips agree on.
    for (const f of found) {
      const agree = found.filter((g) => Math.abs(g.offset - f.offset) <= AGREE_SEC);
      const score = agree.reduce((s, g) => s + g.weight, 0) + agree.length;
      // Changing speed needs a clearly better answer than leaving it as it is.
      const bar = best && best.scale === 1 && scale !== 1 ? best.score * 1.15 : (best?.score ?? 0);
      if (agree.length >= minAgree && score > bar) {
        const offs = agree.map((g) => g.offset).sort((a, b) => a - b);
        const offset = offs[offs.length >> 1]!;
        let rival = 0;
        for (const g of found)
          if (Math.abs(g.offset - offset) > 1)
            rival = Math.max(
              rival,
              found.filter((h) => Math.abs(h.offset - g.offset) <= AGREE_SEC).length,
            );
        best = {
          scale,
          offset,
          confidence: agree.length / usable.length,
          windows: usable.length,
          rival,
          score,
        };
      }
    }
  }
  if (!best) return null;

  // Fine-tune: line starts against speech starts, within a second of the rough fit.
  const sig = onsets(subtitleSignal(cues, best.scale, length));
  const fine: number[] = [];
  for (const w of usable) {
    const pos = Math.round((w.start - best.offset) * RATE);
    const lag = bestLagIn(onsets(voiced(w.speech)), sig, pos - RATE, pos + RATE);
    if (lag !== null) fine.push(w.start - lag / RATE);
  }
  const close = fine.filter((o) => Math.abs(o - best!.offset) <= 0.6).sort((a, b) => a - b);
  // Both fits line up starts with starts, so both carry the voice's lag behind the line.
  const offset = (close.length >= 2 ? close[close.length >> 1]! : best.offset) - ONSET_BIAS_SEC;

  return {
    scale: best.scale,
    offset,
    confidence: best.confidence,
    windows: best.windows,
    rival: best.rival,
  };
}

// ─── Delay that changes along the film ────────────────────────────────────────
// A file made for another cut (an ad break, a recap, a double episode) is right with one
// delay up to some point and another after it. With the whole soundtrack, the delay is
// followed block by block: it may change, but each change has to pay for itself.

const BLOCK_SEC = 10;
const WINDOW_SEC = 120;
const CHANGE_COST = 1200;
/** Extra cost per second of difference: small cuts are far more likely than huge ones. */
const JUMP_COST = 12;
const JUMP_CAP_SEC = 120;
const MIN_PART_SEC = 90;

/** `length` samples from `start`, silence where that falls outside the signal. */
function cut(sig: Float64Array, start: number, length: number): Float64Array {
  const out = new Float64Array(length);
  const a = Math.max(0, start);
  const b = Math.min(sig.length, start + length);
  if (b > a) out.set(sig.subarray(a, b), a - start);
  return out;
}

/** The delays at which some stretch of the film matches well (a few per stretch). */
function candidateDelays(speech: Float64Array, sig: Float64Array): number[] {
  const delays = [0];
  for (let a = 0; a + (WINDOW_SEC / 2) * RATE < speech.length; a += (WINDOW_SEC / 2) * RATE) {
    const part = centred(speech.subarray(a, a + WINDOW_SEC * RATE));
    const from = a - SEARCH_SEC * RATE;
    const seg = cut(sig, from, part.length + 2 * SEARCH_SEC * RATE);
    const scores: [number, number][] = [];
    // A coarse look (every 0.2 s) is enough to propose; the fit is refined afterwards.
    for (let lag = 0; lag + part.length <= seg.length; lag += 20) {
      let sum = 0;
      for (let i = 0; i < part.length; i += 10) sum += part[i]! * seg[i + lag]!;
      scores.push([sum, lag]);
    }
    scores.sort((x, y) => y[0] - x[0]);
    const peaks: number[] = [];
    for (const [, lag] of scores) {
      if (peaks.length >= 4) break;
      if (peaks.every((p) => Math.abs(p - lag) > 2 * RATE)) peaks.push(lag);
    }
    for (const lag of peaks) {
      const delay = (a - from - lag) / RATE;
      if (!delays.some((d) => Math.abs(d - delay) < 0.5)) delays.push(delay);
    }
  }
  return delays;
}

/** The most convincing path of delays through the blocks of the film (Viterbi). */
function followDelays(speech: Float64Array, sig: Float64Array, delays: number[]): number[] {
  const block = BLOCK_SEC * RATE;
  const voice = centred(speech);
  const blocks = Math.ceil(speech.length / block);
  const fit = delays.map((delay) => {
    const shift = Math.round(delay * RATE);
    return Array.from({ length: blocks }, (_, b) => {
      let sum = 0;
      for (let i = b * block; i < Math.min(speech.length, (b + 1) * block); i++)
        sum += voice[i]! * (sig[i - shift] ?? 0);
      return sum;
    });
  });
  const jump = (seconds: number) => JUMP_COST * Math.min(Math.abs(seconds), JUMP_CAP_SEC);
  let score = delays.map((d, k) => fit[k]![0]! - jump(d));
  const back: number[][] = [];
  for (let b = 1; b < blocks; b++) {
    const came: number[] = [];
    score = score.map((stay, k) => {
      let best = stay;
      let from = k;
      for (let j = 0; j < score.length; j++) {
        const moved = score[j]! - CHANGE_COST - jump(delays[k]! - delays[j]!);
        if (moved > best) [best, from] = [moved, j];
      }
      came[k] = from;
      return best + fit[k]![b]!;
    });
    back.push(came);
  }
  let k = 0;
  for (let i = 1; i < score.length; i++) if (score[i]! > score[k]!) k = i;
  const path = [delays[k]!];
  for (let b = blocks - 2; b >= 0; b--) {
    k = back[b]![k]!;
    path.unshift(delays[k]!);
  }
  return path;
}

/**
 * Fits the whole soundtrack's speech to the lines, allowing the delay to change. Null unless
 * every stretch found stands on its own.
 */
export function alignParts(speech: Float64Array, cues: Cue[], scale = 1): SyncResult | null {
  if (cues.length < 10 || speech.length < MIN_PART_SEC * RATE) return null;
  const length = speech.length / RATE + SEARCH_SEC + 10;
  const sig = subtitleSignal(cues, scale, length);
  const path = followDelays(speech, sig, candidateDelays(speech, sig));

  const stretches: { a: number; b: number; delay: number }[] = [];
  path.forEach((delay, i) => {
    const b = Math.min(speech.length, (i + 1) * BLOCK_SEC * RATE);
    const last = stretches.at(-1);
    if (last && last.delay === delay) last.b = b;
    else stretches.push({ a: i * BLOCK_SEC * RATE, b, delay });
  });
  // Too short to be trusted (an ending with no dialogue…): the neighbour's delay goes on.
  const long = stretches.filter((s) => s.b - s.a >= MIN_PART_SEC * RATE);
  if (!long.length) return null;

  const starts = onsets(sig);
  const parts: Part[] = [];
  for (const [i, s] of long.entries()) {
    const heard = speech.subarray(s.a, s.b);
    // On its own, within half a minute of the delay found, it must point to the same place.
    const from = Math.round(s.a - (s.delay + 30) * RATE);
    const near = cut(sig, from, heard.length + 60 * RATE);
    const check = bestLag(heard, near);
    const own = (s.a - from - check.lag) / RATE;
    if (check.clarity < MIN_CLARITY || Math.abs(own - s.delay) > 1.5) return null;
    // Line starts against speech starts, as for a single delay.
    const pos = Math.round(s.a - own * RATE);
    const lag = bestLagIn(onsets(voiced(heard)), starts, pos - RATE, pos + RATE);
    const fine = lag === null ? own : (s.a - lag) / RATE;
    // Over music the starts can wander: a fine fit far from the rough one is not believed.
    const delay = Math.abs(fine - own) <= 0.4 ? fine - ONSET_BIAS_SEC : own;
    const previous = parts.at(-1);
    if (previous && Math.abs(previous.offset - delay) < 1) continue;
    parts.push({ from: i ? s.a / RATE : 0, offset: Math.round(delay * 100) / 100 });
  }
  return {
    scale,
    offset: parts[0]!.offset,
    confidence: 0.9,
    windows: long.length,
    ...(parts.length > 1 ? { parts } : {}),
  };
}

/**
 * A first answer from audio the converter has already written to disk: no download, no waiting
 * for the video, and ready within seconds of the film starting. Uses what is there (at least two
 * minutes), so it is a rough fit near where the viewer is; the clips spread over the film refine it.
 */
/** A first estimate looks only this far, at the speed as it is: the full measurement does the rest. */
export const QUICK_SEARCH_SEC = 60;

/**
 * The fit itself, from the audio (8 kHz mono, 16-bit) of a stretch of film that begins at
 * `startSec`: short windows close together, each looked at on its own.
 */
export function quickAlign(
  pcm: Uint8Array,
  startSec: number,
  cues: Cue[],
  durationSec: number,
  /** How far off the subtitles may be (the sync button looks further). */
  searchSec = QUICK_SEARCH_SEC,
  /** The delay known to hold just before this stretch (see `fitQuick`). */
  prior?: number,
): SyncResult | null {
  const win = QUICK_WINDOW.seconds * 8000 * 2;
  const step = QUICK_WINDOW.step * 8000 * 2;
  const windows: SpeechWindow[] = [];
  for (let at = 0; at + win <= pcm.length; at += step)
    windows.push({
      start: startSec + at / 16000,
      speech: speechFromPcm(pcm.subarray(at, at + win)),
    });
  return fitQuick(windows, cues, durationSec, searchSec, prior);
}

/** The speech of the one-minute windows `quickAlign` cuts a stretch into, from its audio. */
export const QUICK_WINDOW = { seconds: 60, step: 15 };

/** The least audio `confirmDelay` needs. */
export const CONFIRM_MIN_SEC = 60;
/** How far from the delay tested the fit may land and still confirm it. */
const CONFIRM_TOL_SEC = 0.7;
/** How clearly the whole stretch must prefer that delay over any other a second or more away. */
const CONFIRM_CLARITY = 1.2;

/**
 * Whether the audio of a stretch (8 kHz mono, 16-bit, from `startSec`) confirms one delay given
 * in advance: the subtitles as they are (0), or the delay already measured just before. Testing
 * one answer needs far less audio than finding an unknown one: the whole stretch must fit it,
 * clearly, and so must its first and last three quarters on their own. Measured on three episodes
 * with their true timing and delays from -37 to 30 s: never a wrong yes (0 of about 700 stretches
 * at each length), and a right yes for 4 in 10 stretches from one minute of audio and 6 in 10
 * from a minute and a half. Nothing is shown before speech has been checked either way.
 */
export function confirmDelay(
  pcm: Uint8Array,
  startSec: number,
  cues: Cue[],
  delay: number,
): boolean {
  const fits = stretchFits(pcm, startSec, cues);
  if (!fits) return false;
  const near = (f: StretchFit | null) =>
    f !== null && Math.abs(f.offset - delay) <= CONFIRM_TOL_SEC;
  const { whole, first, last } = fits;
  return (
    whole !== null && whole.clarity >= CONFIRM_CLARITY && near(whole) && near(first) && near(last)
  );
}

type StretchFit = { offset: number; clarity: number };

/** The delay the whole stretch fits best, and its first and last three quarters on their own. */
function stretchFits(
  pcm: Uint8Array,
  startSec: number,
  cues: Cue[],
): { whole: StretchFit | null; first: StretchFit | null; last: StretchFit | null } | null {
  const seconds = pcm.length / 16000;
  if (seconds < CONFIRM_MIN_SEC || !cues.length) return null;
  const length = Math.max(...cues.map((c) => c[1])) + QUICK_SEARCH_SEC + seconds + 10;
  const starts = lineStarts(cues, 1, length);
  const fit = (from: number, to: number): StretchFit | null => {
    // Whole 16-bit samples, 8000 a second.
    const speech = speechFromPcm(
      pcm.subarray(Math.floor(from * 8000) * 2, Math.floor(to * 8000) * 2),
    );
    if (!speech.some((v) => v > 0)) return null;
    const at = startSec + from;
    const a = Math.floor((at - QUICK_SEARCH_SEC) * RATE);
    const b = Math.ceil((at + QUICK_SEARCH_SEC) * RATE) + speech.length;
    const seg = framesFrom(starts, a, b);
    if (!seg.some((v) => v > 0)) return null;
    const { lag, clarity } = bestLag(speechRises(speech), seg);
    return { offset: at - (a + lag) / RATE - ONSET_BIAS_SEC, clarity };
  };
  return {
    whole: fit(0, seconds),
    first: fit(0, (seconds * 3) / 4),
    last: fit(seconds / 4, seconds),
  };
}

/**
 * What up to a minute and a half of audio can settle: the delay expected (the one measured just
 * before, else the subtitles as they are) confirmed, or else a clear one found.
 */
export function earlyFit(
  pcm: Uint8Array,
  startSec: number,
  cues: Cue[],
  prior?: number,
): SyncResult | null {
  const expected = prior ?? 0;
  const seconds = Math.round(pcm.length / 16000);
  if (confirmDelay(pcm, startSec, cues, expected)) {
    say(`sync: ${expected.toFixed(2)} s confirmed from ${seconds} s at ${Math.round(startSec)} s`);
    return { scale: 1, offset: expected, confidence: 0.5, windows: 1 };
  }
  const found = findDelay(pcm, startSec, cues);
  if (found === null) return null;
  say(`sync: ${found.toFixed(2)} s found from ${seconds} s at ${Math.round(startSec)} s`);
  return { scale: 1, offset: found, confidence: 0.5, windows: 1 };
}

/** How clearly the whole stretch must prefer the delay it finds when none is given in advance. */
const FIND_CLARITY = 1.5;
/** Answers this close to the edge of the search are look-alikes, not the delay. */
const FIND_EDGE_SEC = 50;

/**
 * Finds an unknown delay from a minute to a minute and a half of audio (after a jump, when the
 * delay there is not the one measured before): the same test as `confirmDelay`, with a clearer
 * fit asked of the whole stretch. On three episodes with their true timing and delays from -37
 * to 30 s: no wrong answer in about 2100 stretches, and a right one for a third of them from one
 * minute of audio, half of them from a minute and a half. The rest wait for the full fit.
 */
export function findDelay(pcm: Uint8Array, startSec: number, cues: Cue[]): number | null {
  const fits = stretchFits(pcm, startSec, cues);
  if (!fits) return null;
  const { whole, first, last } = fits;
  if (!whole || whole.clarity < FIND_CLARITY || Math.abs(whole.offset) > FIND_EDGE_SEC) return null;
  const agrees = (f: StretchFit | null) =>
    f !== null && Math.abs(f.offset - whole.offset) <= CONFIRM_TOL_SEC;
  return agrees(first) && agrees(last) ? Math.round(whole.offset * 100) / 100 : null;
}

/**
 * The delay most windows of a stretch agree on, or null. Windows that overlap can share a
 * mistake, so at least four of them must agree, and twice as many as on any other delay. Measured on two episodes
 * with their true subtitles and delays from -37 to 44 s: no wrong answer from two minutes on.
 */
export function fitQuick(
  windows: SpeechWindow[],
  cues: Cue[],
  durationSec: number,
  searchSec = QUICK_SEARCH_SEC,
  /**
   * The delay known to hold just before this stretch. When this stretch fits another one, the
   * delay changed somewhere in it: the cut is looked for over the whole stretch.
   */
  prior?: number,
): SyncResult | null {
  // A file made for another cut can change delay inside the stretch: follow it window by window.
  const fits = windowFits(windows, cues, searchSec);
  const followed = followCut(fits);
  if (followed) return { ...followed, parts: placeCuts(followed.parts!, windows, cues) };
  if (prior !== undefined) {
    const changed = cutFromPrior(fits, prior);
    if (changed)
      return { ...changed, parts: placeCuts(changed.parts!, windows, cues, changed.span) };
  }
  const found = alignWindows(windows, cues, durationSec, searchSec, [1]);
  if (!found) return null;
  const agreeing = Math.round(found.confidence * found.windows);
  // Four windows at least, and twice as many as agree on anything else: in an episode with
  // music under the dialogue the right delay won 6 of 13 windows and no other more than 2.
  if (agreeing < QUICK_MIN_AGREE || agreeing < 2 * (found.rival ?? 0)) return null;
  const sure = { ...found, confidence: Math.max(found.confidence, 0.5) };
  if (prior === undefined || Math.abs(prior - found.offset) <= 0.6) return sure;
  const begin = Math.min(...windows.map((w) => w.start));
  const end = Math.max(...windows.map((w) => w.start + w.speech.length / RATE));
  const parts = placeCuts(
    [
      { from: begin, offset: prior },
      { from: (begin + end) / 2, offset: Math.round(found.offset * 100) / 100 },
    ],
    windows,
    cues,
    (end - begin) / 2,
  );
  return { ...sure, parts };
}
const QUICK_MIN_AGREE = 4;
/** Windows in a row that must agree for a delay to hold over a part of the stretch. */
const RUN_MIN = 3;

type WindowFit = { start: number; seconds: number; offset: number | null };

/** The delay each window fits best on its own (speed as it is), or null when unclear. */
export function windowFits(windows: SpeechWindow[], cues: Cue[], searchSec: number): WindowFit[] {
  const lastCue = Math.max(0, ...cues.map((c) => c[1]));
  const lastWindow = Math.max(0, ...windows.map((w) => w.start + w.speech.length / RATE));
  const length = Math.max(lastCue, lastWindow) + searchSec + 10;
  const starts = lineStarts(cues, 1, length);
  const sharp = onsets(subtitleSignal(cues, 1, length));
  return [...windows]
    .sort((a, b) => a.start - b.start)
    .map((w) => {
      const fit: WindowFit = { start: w.start, seconds: w.speech.length / RATE, offset: null };
      if (!w.speech.some((v) => v > 0)) return fit;
      const from = Math.floor((w.start - searchSec) * RATE);
      const to = Math.ceil((w.start + searchSec) * RATE) + w.speech.length;
      const seg = framesFrom(starts, from, to);
      if (!seg.some((v) => v > 0)) return fit;
      const { lag, clarity } = bestLag(speechRises(w.speech), seg);
      if (clarity < MIN_CLARITY) return fit;
      const rough = w.start - (from + lag) / RATE;
      const pos = Math.round((w.start - rough) * RATE);
      // The fine look cannot reach before the film's start: the rough fit stands there.
      const fine =
        pos - RATE >= 0 ? bestLagIn(onsets(voiced(w.speech)), sharp, pos - RATE, pos + RATE) : null;
      const exact = fine === null ? rough : w.start - fine / RATE;
      fit.offset = (Math.abs(exact - rough) <= 0.6 ? exact : rough) - ONSET_BIAS_SEC;
      return fit;
    });
}

/**
 * Where exactly each delay starts: windows only say it is somewhere between two of them (half a
 * minute or more). Line by line around there, a voice comes in after the line at one delay or at
 * the other; the cut goes where the lines before it fit the old delay and those after the new.
 */
export function placeCuts(
  parts: Part[],
  windows: SpeechWindow[],
  cues: Cue[],
  /** How far either side of each rough cut to look. */
  span = 45,
): Part[] {
  const sorted = [...windows].sort((a, b) => a.start - b.start);
  if (!sorted.length) return parts;
  const begin = sorted[0]!.start;
  const end = Math.max(...sorted.map((w) => w.start + w.speech.length / RATE));
  // Where voices come in over the whole stretch, from the first window that covers each moment.
  const rises = new Float64Array(Math.ceil((end - begin) * RATE));
  let filled = 0;
  for (const w of sorted) {
    const r = speechRises(w.speech);
    const at = Math.round((w.start - begin) * RATE);
    for (let i = Math.max(filled, at); i < Math.min(rises.length, at + r.length); i++)
      rises[i] = r[i - at]!;
    filled = Math.max(filled, Math.min(rises.length, at + r.length));
  }
  const heard = (videoTime: number) => {
    const at = Math.round((videoTime + ONSET_BIAS_SEC - begin) * RATE);
    let best = 0;
    for (let i = at - 20; i <= at + 30; i++)
      if (i >= 0 && i < rises.length) best = Math.max(best, rises[i]!);
    return best;
  };
  return parts.map((p, k) => {
    if (k === 0) return p;
    const before = parts[k - 1]!.offset;
    const lo = Math.max(begin, p.from - span);
    const hi = Math.min(end, p.from + span);
    const lines = cues
      .map(([s]) => s)
      .filter((s) => s + p.offset >= lo && s + before <= hi)
      .sort((a, b) => a - b);
    if (lines.length < 2) return p;
    const old = lines.map((s) => heard(s + before));
    const now = lines.map((s) => heard(s + p.offset));
    // Score of cutting before line i: old delay for the lines before it, new one from it on.
    let bestI = 0;
    let bestScore = -Infinity;
    let left = 0;
    let right = now.reduce((a, b) => a + b, 0);
    for (let i = 0; i <= lines.length; i++) {
      if (left + right > bestScore) [bestScore, bestI] = [left + right, i];
      if (i < lines.length) {
        left += old[i]!;
        right -= now[i]!;
      }
    }
    const from = bestI < lines.length ? lines[bestI]! + p.offset - 0.5 : lines.at(-1)! + before + 2;
    return { from: Math.round(from * 10) / 10, offset: p.offset };
  });
}

/**
 * The delay just before this stretch is known, and from some point on three windows in a row
 * agree on another one, with none (give or take one) agreeing with the old one after that: the
 * delay changed there. Where music covers the dialogue that is often all a stretch can show of
 * a cut. `span` is how far around the rough cut the exact one is looked for.
 */
export function cutFromPrior(
  fits: WindowFit[],
  prior: number,
): (SyncResult & { span: number }) | null {
  for (let i = 0; i + RUN_MIN <= fits.length; i++) {
    const run = fits.slice(i, i + RUN_MIN);
    if (run.some((f) => f.offset === null)) continue;
    const offsets = run.map((f) => f.offset!).sort((x, y) => x - y);
    if (offsets.at(-1)! - offsets[0]! > AGREE_SEC) continue;
    const offset = Math.round(offsets[RUN_MIN >> 1]! * 100) / 100;
    if (Math.abs(offset - prior) <= 0.6) continue;
    const near = (f: WindowFit) => f.offset !== null && Math.abs(f.offset - prior) <= AGREE_SEC;
    if (fits.slice(i + 1).filter(near).length > 1) return null;
    const lastOld = fits.slice(0, i).filter(near).at(-1);
    const begin = fits[0]!.start;
    const first = run[0]!;
    const oldEnd = lastOld ? lastOld.start + lastOld.seconds / 2 : begin;
    const newStart = first.start + first.seconds / 2;
    const fitted = fits.filter((f) => f.offset !== null).length;
    return {
      scale: 1,
      offset: prior,
      confidence: Math.max(0.5, RUN_MIN / Math.max(1, fitted)),
      windows: fitted,
      parts: [
        { from: begin, offset: prior },
        { from: Math.round(((oldEnd + newStart) / 2) * 10) / 10, offset },
      ],
      // The whole stretch: the windows only roughly say where.
      span: fits.at(-1)!.start + fits.at(-1)!.seconds - begin,
    };
  }
  return null;
}

/**
 * Two or more delays, each held by several windows, one after the other in time: the subtitles
 * were made for another cut and the delay changes in this stretch. Where music covers the
 * dialogue some windows in between fit nothing or something else, so the windows of a delay do
 * not have to be next to each other, only to come before (or after) those of the other, give or
 * take one. Each part starts halfway between the last window of one and the first of the next.
 * Null when the stretch has a single delay (or none).
 */
export function followCut(fits: WindowFit[]): SyncResult | null {
  type Group = { offset: number; members: WindowFit[] };
  let left = fits.filter((f) => f.offset !== null);
  const windows = left.length;
  const groups: Group[] = [];
  for (;;) {
    let best: WindowFit[] = [];
    for (const f of left) {
      const members = left.filter((g) => Math.abs(g.offset! - f.offset!) <= AGREE_SEC);
      if (members.length > best.length) best = members;
    }
    if (best.length < RUN_MIN) break;
    const offsets = best.map((f) => f.offset!).sort((x, y) => x - y);
    const offset = Math.round(offsets[offsets.length >> 1]! * 100) / 100;
    left = left.filter((f) => !best.includes(f));
    if (groups.some((g) => Math.abs(g.offset - offset) <= 0.6)) continue;
    groups.push({ offset, members: best.sort((x, y) => x.start - y.start) });
  }
  if (groups.length < 2) return null;
  groups.sort((x, y) => x.members[0]!.start - y.members[0]!.start);
  const parts: Part[] = [];
  for (const [i, g] of groups.entries()) {
    const before = groups[i - 1];
    if (!before) {
      parts.push({ from: g.members[0]!.start, offset: g.offset });
      continue;
    }
    // One after the other: at most one window of each on the wrong side of the other.
    const lastBefore = before.members.at(-1)!.start;
    const firstHere = g.members[0]!.start;
    const late = before.members.filter((f) => f.start > firstHere).length;
    const early = g.members.filter((f) => f.start < lastBefore).length;
    if (late > 1 || early > 1) return null;
    const a = before.members.filter((f) => f.start <= firstHere).at(-1) ?? before.members.at(-1)!;
    const z = g.members.find((f) => f.start >= lastBefore) ?? g.members[0]!;
    const from = (a.start + a.seconds / 2 + z.start + z.seconds / 2) / 2;
    parts.push({ from: Math.round(from * 10) / 10, offset: g.offset });
  }
  const agreeing = groups.reduce((n, g) => n + g.members.length, 0);
  return {
    scale: 1,
    offset: parts[0]!.offset,
    confidence: Math.max(0.5, agreeing / Math.max(1, windows)),
    windows,
    parts,
  };
}
