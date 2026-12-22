/**
 * Subtitle sync from the film's own audio: line the subtitles up with when people
 * actually speak.
 *
 * Reading the whole soundtrack would mean downloading the whole film, so we sample:
 * a handful of short clips spread over the film. In each clip we mark the moments
 * with speech (voice-band loudness), and slide it along the subtitle timeline (where
 * the lines say someone talks) to find where they agree best. Every clip yields one
 * "video time ↔ subtitle time" pair; together they give the delay *and* the speed
 * (a file timed for 23.976 fps drifts on a 25 fps copy), measured, not guessed.
 */
import { spawn } from 'node:child_process';
import { playbackNeeds } from './hls.ts';
import { log } from './log.ts';
import { ffmpegPath } from './media.ts';
import { localUrl } from './remote.ts';
import { withDirectUrl } from './resolve.ts';

/** Frames per second of the speech / subtitle signals (10 ms resolution). */
export const RATE = 100;

const FILM = 24000 / 1001;
/** Speeds to try: as-is and the usual frame-rate conversions (subtitle fps → video fps). */
export const SCALES = [1, FILM / 25, 25 / FILM, 24 / 25, 25 / 24, FILM / 24, 24 / FILM];

export type Cue = [start: number, end: number];
export type SyncResult = {
  /** Video time = subtitle time × scale + offset. */
  scale: number;
  offset: number;
  /** Share of the clips that agree with this answer (0–1). */
  confidence: number;
  /** Clips that had speech and were used. */
  windows: number;
  /** The delay changes along the film (a cut, a longer recap): from each video time on. */
  parts?: Part[];
};

export type Part = { from: number; offset: number };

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

/**
 * Speech activity from 8 kHz mono 16-bit PCM (already band-passed to the voice range):
 * frames louder than the clip's own background, with short pauses filled in (a
 * subtitle line spans the breaths between words).
 */
export function speechFromPcm(pcm: Buffer): Float64Array {
  const frame = 8000 / RATE;
  const n = Math.floor(pcm.length / 2 / frame);
  const loud = new Float64Array(n);
  for (let f = 0; f < n; f++) {
    let sum = 0;
    for (let i = 0; i < frame; i++) {
      const x = pcm.readInt16LE((f * frame + i) * 2);
      sum += x * x;
    }
    loud[f] = 10 * Math.log10(sum / frame + 1e-9);
  }
  if (!n) return loud;
  const sorted = Float64Array.from(loud).sort();
  const floor = sorted[Math.floor(n * 0.2)]!;
  const high = sorted[Math.floor(n * 0.95)]!;
  if (high - floor < 6) return new Float64Array(n); // flat: silence or constant noise
  const thr = floor + 0.45 * (high - floor);
  const on = loud.map((v) => (v > thr ? 1 : 0));
  return close(on, 15);
}

/** Morphological closing: fill gaps shorter than 2 × r frames. */
function close(sig: Float64Array, r: number): Float64Array {
  const grow = (src: Float64Array, val: number) => {
    const out = new Float64Array(src.length).fill(1 - val);
    let last = -Infinity;
    for (let i = 0; i < src.length; i++) {
      if (src[i] === val) last = i;
      if (i - last <= r) out[i] = val;
    }
    last = Infinity;
    for (let i = src.length - 1; i >= 0; i--) {
      if (src[i] === val) last = i;
      if (last - i <= r) out[i] = val;
    }
    return out;
  };
  return grow(grow(sig, 1), 0);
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

// ─── Onsets ───────────────────────────────────────────────────────────────────
// Subtitles stay up after a line ends (reading time), so matching whole blocks leans
// early. What viewers notice is the line *appearing* when the person *starts* talking:
// the final fit lines up starts with starts.

const ONSET_SPREAD = 10; // ±0.1 s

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
const SEARCH_SEC = 330;
/** Clips agreeing within this many seconds count as the same answer. */
const AGREE_SEC = 0.25;
const MIN_CLARITY = 1.08;

/** Best speed and delay for these clips (null when they don't agree on anything). */
export function alignWindows(
  windows: SpeechWindow[],
  cues: Cue[],
  durationSec: number,
): SyncResult | null {
  const usable = windows.filter((w) => w.speech.some((v) => v > 0));
  if (usable.length < 2 || cues.length < 10) return null;
  const lastCue = Math.max(...cues.map((c) => c[1]));
  const length = Math.max(durationSec, lastCue * 1.1) + SEARCH_SEC + 10;

  let best: (SyncResult & { score: number }) | null = null;
  for (const scale of SCALES) {
    const sig = subtitleSignal(cues, scale, length);
    const found: { offset: number; weight: number }[] = [];
    for (const w of usable) {
      const from = Math.max(0, Math.floor((w.start - SEARCH_SEC) * RATE));
      const to = Math.min(sig.length, Math.ceil((w.start + SEARCH_SEC) * RATE) + w.speech.length);
      const seg = sig.subarray(from, to);
      if (!seg.some((v) => v > 0)) continue;
      const { lag, clarity } = bestLag(w.speech, seg);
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
      if (agree.length >= 2 && score > bar) {
        const offs = agree.map((g) => g.offset).sort((a, b) => a - b);
        best = {
          scale,
          offset: offs[offs.length >> 1]!,
          confidence: agree.length / usable.length,
          windows: usable.length,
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
    const lag = bestLagIn(onsets(w.speech), sig, pos - RATE, pos + RATE);
    if (lag !== null) fine.push(w.start - lag / RATE);
  }
  const close = fine.filter((o) => Math.abs(o - best!.offset) <= 0.6).sort((a, b) => a - b);
  const offset = close.length >= 2 ? close[close.length >> 1]! : best.offset;

  return {
    scale: best.scale,
    offset,
    confidence: best.confidence,
    windows: best.windows,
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
    const lag = bestLagIn(onsets(heard), starts, pos - RATE, pos + RATE);
    const fine = lag === null ? own : (s.a - lag) / RATE;
    // Over music the starts can wander: a fine fit far from the rough one is not believed.
    const delay = Math.abs(fine - own) <= 0.4 ? fine : own;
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

// ─── Reading the audio ────────────────────────────────────────────────────────

/** Voice-band audio of one clip, as speech activity. */
export function speechWindow(
  input: string,
  start: number,
  seconds: number,
  timeoutMs = 60_000,
  signal?: AbortSignal,
  audioIndex = 0,
  /** Listen to the centre channel alone, where a surround mix puts the voices. */
  centre = false,
): Promise<Float64Array> {
  return new Promise((resolve, reject) => {
    if (!ffmpegPath) return reject(new Error('ffmpeg is not available'));
    if (signal?.aborted) return reject(new Error('aborted'));
    const proc = spawn(
      ffmpegPath,
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-nostdin',
        // One thread is plenty for audio, and leaves the processor to the video.
        '-threads',
        '1',
        '-ss',
        start.toFixed(2),
        '-i',
        input,
        '-t',
        String(seconds),
        '-map',
        `0:a:${audioIndex}`,
        '-vn',
        '-sn',
        '-dn',
        '-ac',
        '1',
        '-ar',
        '8000',
        '-af',
        `${centre ? 'pan=mono|c0=FC,' : ''}highpass=f=100,lowpass=f=3800`,
        '-f',
        's16le',
        'pipe:1',
      ],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] },
    );
    const chunks: Buffer[] = [];
    proc.stdout.on('data', (d: Buffer) => chunks.push(d));
    const timer = setTimeout(() => proc.kill('SIGKILL'), timeoutMs);
    // The player gave up on this answer (switched subtitles): stop spending CPU on it.
    const onAbort = () => proc.kill('SIGKILL');
    signal?.addEventListener('abort', onAbort, { once: true });
    proc.on('error', (err) => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      reject(err);
    });
    proc.on('close', () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      if (signal?.aborted) return reject(new Error('aborted'));
      const pcm = Buffer.concat(chunks);
      if (pcm.length < 8000 * 2 * 10) return reject(new Error('Too little audio'));
      resolve(speechFromPcm(pcm));
    });
  });
}

/** Up to this long, the whole soundtrack is read when clips don't settle it. */
const WHOLE_SEC = 3600;
const EPISODE_SEC = 1800;
const CLIPS = 8;
const CLIP_SEC = 60;
/** Read in this order: the first four already cover the film from start to end. */
const ORDER = [0, 7, 3, 5, 1, 6, 2, 4];
/** Enough to stop reading: this many clips with speech, and this share of them agreeing. */
const SURE_CLIPS = 4;
const SURE = 0.8;

/**
 * Listens to more of the film only while the answer isn't clear: most films are settled by
 * four clips, a third of the reading that always taking everything would cost.
 */
export async function sampleAndAlign(
  listen: (start: number, seconds: number) => Promise<Float64Array>,
  cues: Cue[],
  durationSec: number,
  signal?: AbortSignal,
  /** Asked for by hand: when still unsure, listen between the first clips too. */
  thorough = false,
  /** Clips read at once in the first round (more on a connection that can take it). */
  atOnce = 2,
  /** Stop after the first round: the caller has a better way when that isn't clear. */
  brief = false,
): Promise<SyncResult | null> {
  // Skip the opening and the end credits; spread the clips over the rest.
  const first = ORDER.map((i) => durationSec * (0.06 + (i * 0.82) / (CLIPS - 1)));
  const between = Array.from(
    { length: CLIPS - 1 },
    (_, i) => durationSec * (0.06 + ((i + 0.5) * 0.82) / (CLIPS - 1)),
  );
  const starts = thorough ? [...first, ...between] : first;
  const windows: SpeechWindow[] = [];
  // Two at a time: quick, without hammering a torrent or a remote server.
  for (let i = 0, size = atOnce; i < starts.length; i += size, size = 2) {
    if (i === CLIPS && thorough) {
      const soFar = alignWindows(windows, cues, durationSec);
      if (soFar && soFar.confidence >= 0.5) return soFar;
    }
    const batch = await Promise.allSettled(
      starts
        .slice(i, i + size)
        .map(async (start) => ({ start, speech: await listen(start, CLIP_SEC) })),
    );
    if (signal?.aborted) throw new Error('aborted');
    for (const r of batch) if (r.status === 'fulfilled') windows.push(r.value);
    if (windows.length < SURE_CLIPS) continue;
    const result = alignWindows(windows, cues, durationSec);
    if (result && result.windows >= SURE_CLIPS && result.confidence >= SURE) return result;
    if (brief) return result;
  }
  return alignWindows(windows, cues, durationSec);
}

/**
 * The clips already listened to: another subtitle file for the same film is measured without
 * downloading the audio again.
 */
const heard = new Map<string, Float64Array>();
/** Audio tracks (by file and track) whose centre channel has no voices in it. */
const noCentre = new Set<string>();

/** Longest a clip waits for the video being watched, so a stuck one can't hold sync forever. */
const PLAYBACK_WAIT_MS = 45_000;

/** Reading a clip means 60 MB or more of the film: not while the viewer's video is running dry. */
async function letPlaybackFirst(signal?: AbortSignal): Promise<void> {
  const until = Date.now() + PLAYBACK_WAIT_MS;
  while (playbackNeeds() && Date.now() < until) {
    if (signal?.aborted) throw new Error('aborted');
    await new Promise((r) => setTimeout(r, 500));
  }
}

async function listenTo(
  input: string,
  start: number,
  seconds: number,
  audioIndex: number,
  surround: boolean,
  signal?: AbortSignal,
): Promise<Float64Array> {
  const key = `${input}|${audioIndex}|${start.toFixed(2)}`;
  const hit = heard.get(key);
  if (hit) return hit;
  await letPlaybackFirst(signal);
  const speech = await withDirectUrl(
    input,
    async (target) => {
      const url = await localUrl(target, true);
      const read = (centre: boolean) =>
        speechWindow(
          url,
          start,
          seconds,
          seconds > 120 ? 300_000 : 60_000,
          signal,
          audioIndex,
          centre,
        );
      const track = `${input}|${audioIndex}`;
      if (surround && !noCentre.has(track)) {
        // A layout without a named centre, or a silent one: listen to the whole mix.
        const voices = await read(true).catch(() => null);
        if (voices?.some((v) => v > 0)) return voices;
        // Said once is enough: asking every clip costs a second read of it (60 MB on a film of
        // 8 Mbit/s, measured), and a silent centre stays silent for the whole file.
        if (!signal?.aborted) noCentre.add(track);
      }
      return read(false);
    },
    signal,
  );
  heard.set(key, speech);
  if (heard.size > 200) heard.delete(heard.keys().next().value!);
  return speech;
}

const cache = new Map<string, Promise<SyncResult | null>>();
/** Tail of the line of waiting sync jobs. */
let queue: Promise<void> = Promise.resolve();

const cuesKey = (cues: Cue[]) => {
  let h = 0;
  for (const [s, e] of cues) h = (h * 31 + Math.round(s * 100) * 7 + Math.round(e * 100)) | 0;
  return `${cues.length}:${h}`;
};

/** Samples the film's audio and fits the subtitles to the speech in it. Cached. */
export function syncSubtitles(
  input: string,
  cues: Cue[],
  durationSec: number,
  signal?: AbortSignal,
  /** The audio track being played: a dub speaks at other moments than the original. */
  audioIndex = 0,
  { surround = false, thorough = false, fast = false } = {},
): Promise<SyncResult | null> {
  const key = `${input}|${audioIndex}|${thorough}|${cuesKey(cues)}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const run = async (): Promise<SyncResult | null> => {
    if (signal?.aborted) throw new Error('aborted');
    const started = Date.now();
    let clips = 0;
    let result = await sampleAndAlign(
      async (start, seconds) => {
        const speech = await listenTo(input, start, seconds, audioIndex, surround, signal);
        clips++;
        return speech;
      },
      cues,
      durationSec,
      signal,
      thorough,
      // An episode: when four clips don't settle it, the whole soundtrack is a better use of
      // the connection than four more.
      fast ? SURE_CLIPS : 2,
      durationSec <= EPISODE_SEC && !thorough,
    );
    // Not clear from clips: perhaps the delay changes along the way. That takes the whole
    // soundtrack, so for a long film only when the viewer asked.
    if ((!result || result.confidence < SURE) && (durationSec <= WHOLE_SEC || thorough)) {
      const whole = await listenTo(input, 0, Math.ceil(durationSec), audioIndex, surround, signal);
      const followed = alignParts(whole, cues);
      // A single delay from clips that already agreed well enough is not overruled.
      if (followed && (followed.parts || !result || result.confidence < 0.5)) result = followed;
      // Four clips of which only half agree are not enough to move the lines by themselves.
      else if (result && result.confidence < 0.75 && durationSec <= EPISODE_SEC) result = null;
    }
    const took = `${((Date.now() - started) / 1000).toFixed(1)} s${surround ? ', surround' : ''}${thorough ? ', thorough' : ''}`;
    log(
      result
        ? `sync: ${result.parts ? `${result.parts.length} parts (${result.parts.map((p) => `${p.offset} s from ${Math.round(p.from)} s`).join(', ')}), ` : ''}×${result.scale.toFixed(4)} ${result.offset.toFixed(2)} s, ${Math.round(result.confidence * 100)}% of ${result.windows} clips, ${took}`
        : `sync: no answer from ${clips} clips, ${took}`,
    );
    return result;
  };
  const p = (async () => {
    // One job at a time: switching subtitles quickly must not pile up ffmpeg processes
    // that starve the video being played.
    const previous = queue;
    let release!: () => void;
    queue = new Promise<void>((r) => (release = r));
    await previous;
    try {
      return await run();
    } finally {
      release();
    }
  })();
  cache.set(key, p);
  p.catch(() => cache.delete(key));
  if (cache.size > 200) cache.delete(cache.keys().next().value!);
  return p;
}
