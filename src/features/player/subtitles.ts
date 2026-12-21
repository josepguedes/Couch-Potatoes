/** Subtitles: we render cues ourselves so size, position and delay are adjustable. */
import { isEmbeddedSubtitleUrl, subtitleProxyUrl } from '@/features/addons/streamingServer';

export type Cue = { start: number; end: number; text: string };

const TIME = /(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/;

function toSeconds(stamp: string): number | null {
  const m = TIME.exec(stamp);
  if (!m) return null;
  const [, h = '0', min, s, ms] = m;
  return Number(h) * 3600 + Number(min) * 60 + Number(s) + Number(ms!.padEnd(3, '0')) / 1000;
}

/** ASS/SSA `Dialogue:` lines → cues (override codes removed, \\N kept as line breaks). */
function parseAss(text: string): Cue[] {
  let fields: string[] = [];
  const cues: Cue[] = [];
  for (const line of text.split('\n')) {
    const fmt = /^Format:\s*(.+)$/i.exec(line);
    if (fmt && /\bText\b/i.test(fmt[1]!)) {
      fields = fmt[1]!.split(',').map((f) => f.trim().toLowerCase());
      continue;
    }
    const dlg = /^Dialogue:\s*(.+)$/i.exec(line);
    if (!dlg) continue;
    const names = fields.length
      ? fields
      : [
          'layer',
          'start',
          'end',
          'style',
          'name',
          'marginl',
          'marginr',
          'marginv',
          'effect',
          'text',
        ];
    const parts = dlg[1]!.split(',');
    const textIdx = names.indexOf('text');
    const get = (f: string) => parts[names.indexOf(f)] ?? '';
    const start = toSeconds(get('start'));
    const end = toSeconds(get('end'));
    const body = parts
      .slice(textIdx)
      .join(',')
      .replace(/\{[^}]*\}/g, '')
      .replace(/\\[Nn]/g, '\n')
      .replace(/\\h/g, ' ')
      .trim();
    if (start !== null && end !== null && end > start && body)
      cues.push({ start, end, text: body });
  }
  return cues;
}

/** Parses SRT, WebVTT and ASS/SSA into cues (formatting tags removed, line breaks kept). */
export function parseSubtitles(raw: string): Cue[] {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (/^\s*\[Script Info\]/i.test(text) || /^Dialogue:/m.test(text)) {
    return parseAss(text).sort((x, y) => x.start - y.start);
  }
  const cues: Cue[] = [];
  // Cues start at a timing line. Blank lines normally end one, but badly made files leave
  // them out (or put one inside a cue), so a cue also ends where the next one begins, and
  // the counter line ("12") in front of that next timing line is not part of its text.
  const lines = text.split('\n');
  let cur: { start: number; end: number; body: string[] } | null = null;
  const flush = () => {
    if (cur) {
      const body = cleanText(cur.body.join('\n'));
      if (body) cues.push({ start: cur.start, end: cur.end, text: body });
    }
    cur = null;
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (line.includes('-->')) {
      flush();
      const [a, b] = line.split('-->');
      const start = toSeconds(a ?? '');
      const end = toSeconds(b ?? '');
      if (start !== null && end !== null && end > start) cur = { start, end, body: [] };
    } else if (cur) {
      if (line.trim() === '') {
        // A blank line ends the cue unless more text follows before the next timing line.
        let j = i + 1;
        while (j < lines.length && lines[j]!.trim() === '') j++;
        const next = lines[j] ?? '';
        const nextStartsCue =
          j >= lines.length ||
          next.includes('-->') ||
          /^\d+$/.test(next.trim()) ||
          /^(NOTE|STYLE|REGION)\b/.test(next) ||
          lines[j + 1]?.includes('-->');
        if (nextStartsCue) flush();
      } else if (/^\d+$/.test(line.trim()) && lines[i + 1]?.includes('-->')) {
        flush();
      } else {
        cur.body.push(line);
      }
    }
  }
  flush();
  return cues.sort((x, y) => x.start - y.start);
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  lrm: '',
  rlm: '',
};

/** Formatting tags, style codes and HTML entities out of a cue's text. */
function cleanText(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, '') // <i>, <b>, <font …>, VTT voice tags
    .replace(/\{\\[^}]*\}/g, '') // {\an8} style codes
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === '#') {
        const n = e[1]!.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
        return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

/** Cue showing at `time` (binary search; cues are sorted). */
export function cueAt(cues: Cue[], time: number): Cue | null {
  let lo = 0;
  let hi = cues.length - 1;
  let found: Cue | null = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const c = cues[mid]!;
    if (c.start <= time) {
      if (time < c.end) found = c;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  if (found) return found;
  // Overlapping cues: check a few before.
  for (let i = Math.min(lo, cues.length) - 1; i >= Math.max(0, lo - 5); i--) {
    const c = cues[i]!;
    if (c.start <= time && time < c.end) return c;
  }
  return null;
}

/** UTF-8 when valid, else Windows-1252 (common for Portuguese .srt files). */
/** What windows-1252 puts where Latin-1 has control codes: code point → byte. */
const CP1252: Record<number, number> = {
  0x20ac: 0x80,
  0x201a: 0x82,
  0x0192: 0x83,
  0x201e: 0x84,
  0x2026: 0x85,
  0x2020: 0x86,
  0x2021: 0x87,
  0x02c6: 0x88,
  0x2030: 0x89,
  0x0160: 0x8a,
  0x2039: 0x8b,
  0x0152: 0x8c,
  0x017d: 0x8e,
  0x2018: 0x91,
  0x2019: 0x92,
  0x201c: 0x93,
  0x201d: 0x94,
  0x2022: 0x95,
  0x2013: 0x96,
  0x2014: 0x97,
  0x02dc: 0x98,
  0x2122: 0x99,
  0x0161: 0x9a,
  0x203a: 0x9b,
  0x0153: 0x9c,
  0x017e: 0x9e,
  0x0178: 0x9f,
};
/** "Ã" followed by what UTF-8 turns into when it is read as windows-1252 ("Ã§", "Ã£", "Ãº"). */
const MOJIBAKE =
  /Ã[\u0080-\u00bf\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6\u02dc\u2013-\u203a\u20ac\u2122]/g;

/**
 * Some files were saved as UTF-8 twice, so Portuguese comes out as "execuÃ§Ã£o". Reading the
 * text back as windows-1252 bytes and decoding those as UTF-8 undoes it; text that doesn't
 * survive that is left alone.
 */
export function repairMojibake(text: string): string {
  const bad = text.match(MOJIBAKE)?.length ?? 0;
  if (bad < 3) return text;
  // Mostly broken accents: a real "Ã" (as in "NÃO") is followed by a plain letter.
  const accented = text.match(/[\u0080-\uffff]/g)?.length ?? 0;
  if (bad * 6 < accented) return text;
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    const b = c < 256 ? c : CP1252[c];
    if (b === undefined) return text;
    bytes[i] = b;
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return text;
  }
}

export function decodeSubtitleBytes(buf: ArrayBuffer): string {
  // UTF-16 files (some tools save them that way) start with a byte-order mark.
  const head = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
  if (head[0] === 0xff && head[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf);
  if (head[0] === 0xfe && head[1] === 0xff) return new TextDecoder('utf-16be').decode(buf);
  try {
    return repairMojibake(new TextDecoder('utf-8', { fatal: true }).decode(buf));
  } catch {
    return new TextDecoder('windows-1252').decode(buf);
  }
}

// ─── Polite downloads ─────────────────────────────────────────────────────────
// Subtitle hosts answer "too many requests" (429) when a dozen files are asked for at once,
// which looked like a bad file and made the player skip good ones. So only a few go at a
// time, and a refusal for being too fast is asked again after the wait it names.

const MAX_AT_ONCE = 3;
let active = 0;
const waiting: (() => void)[] = [];

async function takeTurn<T>(work: () => Promise<T>): Promise<T> {
  if (active >= MAX_AT_ONCE) await new Promise<void>((resolve) => waiting.push(resolve));
  active++;
  try {
    return await work();
  } finally {
    active--;
    waiting.shift()?.();
  }
}

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => (clearTimeout(t), reject(new DOMException('Aborted', 'AbortError'))),
      { once: true },
    );
  });

/** `fetch`, asked again (twice at most) when the host says to slow down or is busy. */
export async function politeFetch(
  url: string,
  signal: AbortSignal,
  timeoutMs?: number,
): Promise<Response> {
  return takeTurn(async () => {
    for (let attempt = 0; ; attempt++) {
      // Each try gets its own limit, started now: waiting for a turn doesn't count.
      const res = await fetch(url, {
        signal: timeoutMs ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : signal,
      });
      if ((res.status !== 429 && res.status !== 503) || attempt >= 2) return res;
      const named = Number(res.headers.get('Retry-After'));
      await pause(Math.min(3000, named > 0 ? named * 1000 : 1200 * (attempt + 1)), signal);
    }
  });
}

export type SubtitleFile = {
  cues: Cue[];
  /** False while the server is still extracting an embedded track (ask again later). */
  complete: boolean;
};

export async function fetchSubtitles(
  url: string,
  serverUrl: string | null,
  signal?: AbortSignal,
): Promise<SubtitleFile> {
  const get = async (u: string, ms: number, outer?: AbortSignal): Promise<SubtitleFile> => {
    // A host that never answers must not stall the whole list. Tracks inside the video are
    // read by our own server, which can take a while on a torrent: those get longer.
    const embedded = isEmbeddedSubtitleUrl(u);
    const signals = [signal, outer].filter((x): x is AbortSignal => Boolean(x));
    if (embedded) signals.push(AbortSignal.timeout(120_000));
    const mine = AbortSignal.any(signals);
    // Files from the web go a few at a time; ours (read from the video) are not queued.
    const res = embedded ? await fetch(u, { signal: mine }) : await politeFetch(u, mine, ms);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const cues = parseSubtitles(decodeSubtitleBytes(await res.arrayBuffer()));
    const complete = res.headers.get('X-Subtitle-Complete') !== '0';
    // An empty, finished file is as good as a failed one: let the player try another.
    if (!cues.length && complete) throw new Error('No subtitles in the file');
    return { cues, complete };
  };
  if (isEmbeddedSubtitleUrl(url)) return get(url, 8_000);

  // Straight from the host, but a blocked (CORS) or slow one must not cost seconds: a proxy
  // is asked too as soon as the first try fails, or hasn't answered in 1.5 s, and whichever
  // returns a file first wins. The proxy is the streaming server, or the site's own one when
  // this computer has no server (or its server can't reach the host).
  const loser = new AbortController();
  const direct = get(url, 8_000, loser.signal);
  const viaSite = () => get(`/api/subtitles?url=${encodeURIComponent(url)}`, 8_000, loser.signal);
  const viaProxy = () =>
    serverUrl
      ? get(subtitleProxyUrl(serverUrl, url), 8_000, loser.signal).catch((err: unknown) => {
          if (loser.signal.aborted) throw err;
          return viaSite();
        })
      : viaSite();
  const hedge = new Promise<SubtitleFile>((resolve, reject) => {
    const start = () => viaProxy().then(resolve, reject);
    const timer = setTimeout(start, 1_500);
    direct.catch((err: unknown) => {
      clearTimeout(timer);
      if (err instanceof Error && err.message === 'No subtitles in the file') reject(err);
      else start();
    });
  });
  try {
    return await Promise.any([direct, hedge]);
  } catch (err) {
    const errors = (err as AggregateError).errors ?? [];
    throw (
      errors.find((e: unknown) => e instanceof Error && e.message === 'No subtitles in the file') ??
      errors[0] ??
      err
    );
  } finally {
    loser.abort();
  }
}

// ─── Choosing a file that works ───────────────────────────────────────────────

/**
 * Does this file plausibly belong to a video `duration` seconds long? A file made for
 * another cut (or another episode) runs well past the end or stops far too early.
 */
export function fitsDuration(cues: Cue[], duration: number): boolean {
  if (!duration || !cues.length) return true;
  const last = cues.reduce((m, c) => Math.max(m, c.end), 0);
  return last <= duration + 90 && last >= duration * 0.5;
}

export type SubtitlePick = { url: string; file: SubtitleFile };

/** Most files tried for one language before giving up. */
export const MAX_SUBTITLE_TRIES = 15;

/**
 * Tries the files for one language, a few at a time and in order, and returns the
 * first that downloads, has cues and fits the video's length. If none fits, the first
 * one that works at all; failing that, an embedded track the server is still reading.
 */
export async function pickWorkingSubtitle(
  urls: string[],
  load: (url: string) => Promise<SubtitleFile>,
  duration: number,
  signal?: AbortSignal,
  ahead = 4,
): Promise<SubtitlePick> {
  let loose: SubtitlePick | null = null;
  let partial: SubtitlePick | null = null;
  let pending: SubtitlePick | null = null;
  const list = urls.slice(0, MAX_SUBTITLE_TRIES);
  // Several files download at once, but they are judged in order, so the best-ranked one
  // that works is taken the moment it (and the ones ranked above it) have answered, without
  // waiting for the slowest of a batch.
  const jobs = new Map<number, Promise<PromiseSettledResult<SubtitleFile>>>();
  const start = (i: number) => {
    if (i < list.length && !jobs.has(i)) {
      jobs.set(
        i,
        load(list[i]!).then(
          (value) => ({ status: 'fulfilled' as const, value }),
          (reason: unknown) => ({ status: 'rejected' as const, reason }),
        ),
      );
    }
  };
  for (let i = 0; i < list.length; i++) {
    // A track inside the video is only read when its turn comes: it means reading the file.
    for (let k = i; k < i + ahead; k++)
      if (k === i || !isEmbeddedSubtitleUrl(list[k] ?? '')) start(k);
    const r = await jobs.get(i)!;
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (r.status !== 'fulfilled') continue;
    const pick = { url: list[i]!, file: r.value };
    if (!r.value.cues.length) {
      pending ??= pick;
      continue;
    }
    // A track still being extracted (a torrent is read as it downloads) only covers the
    // start of the film: a complete file that fits beats it, so keep looking.
    if (!r.value.complete) {
      partial ??= pick;
      continue;
    }
    if (fitsDuration(r.value.cues, duration)) return pick;
    loose ??= pick;
  }
  const best = loose ?? partial ?? pending;
  if (!best) throw new Error('No working subtitles');
  return best;
}

// ─── Timing (speed and offset) ────────────────────────────────────────────────
// A file timed for another release drifts: one made for a 23.976 fps copy runs about
// 4% slow on a 25 fps (PAL) copy, so the gap grows minute by minute and no fixed delay
// fixes it. Cue time × scale + offset = video time.

export type Timing = {
  scale: number;
  offset: number;
  /** A file made for another cut: the delay that holds from each video time on. */
  parts?: { from: number; offset: number }[];
};
export const NO_TIMING: Timing = { scale: 1, offset: 0 };

const FILM = 24000 / 1001; // 23.976
/** Frame-rate conversions files are commonly off by (subtitle fps → video fps). */
export const SPEEDS: { id: string; label: string; scale: number }[] = [
  { id: '23.976-25', label: '23.976 → 25 fps', scale: FILM / 25 },
  { id: '25-23.976', label: '25 → 23.976 fps', scale: 25 / FILM },
  { id: '24-25', label: '24 → 25 fps', scale: 24 / 25 },
  { id: '25-24', label: '25 → 24 fps', scale: 25 / 24 },
  { id: '23.976-24', label: '23.976 → 24 fps', scale: FILM / 24 },
  { id: '24-23.976', label: '24 → 23.976 fps', scale: 24 / FILM },
];
const SCALES = [1, ...SPEEDS.map((s) => s.scale)];

function nearest(sorted: number[], x: number): number {
  let lo = 0;
  let hi = sorted.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid]! < x) lo = mid + 1;
    else hi = mid;
  }
  const a = sorted[lo]!;
  const b = sorted[lo - 1];
  return b !== undefined && Math.abs(b - x) < Math.abs(a - x) ? b : a;
}

/** How well `cues` line up with `ref` at one scale: best offset and share of matches. */
function fitAt(refStarts: number[], cues: Cue[], scale: number) {
  const refEnd = refStarts[refStarts.length - 1]! + 5;
  const sample = cues.filter((c) => c.start * scale <= refEnd + 120);
  if (sample.length < 15) return null;
  const diffs = sample.map((c) => nearest(refStarts, c.start * scale) - c.start * scale);
  // Most common offset, in 0.2 s buckets.
  const buckets = new Map<number, number>();
  for (const d of diffs) {
    if (Math.abs(d) > 120) continue;
    const k = Math.round(d / 0.2);
    buckets.set(k, (buckets.get(k) ?? 0) + 1);
  }
  let bestK = 0;
  let bestN = -1;
  for (const [k, n] of buckets) {
    const around = n + (buckets.get(k - 1) ?? 0) + (buckets.get(k + 1) ?? 0);
    if (around > bestN) [bestK, bestN] = [k, around];
  }
  const close = diffs.filter((d) => Math.abs(d - bestK * 0.2) <= 0.3).sort((a, b) => a - b);
  if (!close.length) return null;
  const offset = close[close.length >> 1]!;
  return { offset, score: close.length / sample.length };
}

/**
 * Speed and offset that line `cues` up with a reference track known to be in sync with
 * the video (a track inside the file, any language). Null when they don't line up at all.
 */
export function alignTiming(ref: Cue[], cues: Cue[]): Timing | null {
  if (ref.length < 15 || cues.length < 15) return null;
  const refStarts = ref.map((c) => c.start).sort((a, b) => a - b);
  const fits = SCALES.map((scale) => ({ scale, fit: fitAt(refStarts, cues, scale) }));
  const plain = fits[0]!.fit;
  let best = fits[0]!;
  for (const f of fits) if ((f.fit?.score ?? 0) > (best.fit?.score ?? 0)) best = f;
  if (!best.fit || best.fit.score < 0.35) return null;
  // Only change speed when it clearly lines up better than as-is.
  if (best.scale !== 1 && plain && best.fit.score < plain.score + 0.15) best = fits[0]!;
  const fit = best.fit!;
  if (fit.score < 0.35) return null;
  return { scale: best.scale, offset: Math.abs(fit.offset) < 0.1 ? 0 : fit.offset };
}

/**
 * Without a reference: a file that runs past the end of the video but fits once slowed
 * from film speed to PAL speed was made for the slower release.
 */
export function guessTimingFromDuration(cues: Cue[], duration: number): Timing | null {
  if (!duration || cues.length < 15) return null;
  const last = cues.reduce((m, c) => Math.max(m, c.end), 0);
  if (last <= duration + 30) return null;
  for (const { scale } of SPEEDS) {
    if (scale >= 1) continue;
    const end = last * scale;
    if (end <= duration && end >= duration * 0.85) return { scale, offset: 0 };
  }
  return null;
}

/** Cue time to look up for a video time, given the timing and the viewer's delay. */
export const cueTime = (videoTime: number, timing: Timing, delay = 0) => {
  const part = timing.parts?.findLast((p) => p.from <= videoTime - delay);
  return (videoTime - delay - (part?.offset ?? timing.offset)) / timing.scale;
};

// ─── Languages ────────────────────────────────────────────────────────────────

const ISO3_TO_2: Record<string, string> = {
  por: 'pt',
  pob: 'pt-BR',
  ptb: 'pt-BR',
  eng: 'en',
  spa: 'es',
  fre: 'fr',
  fra: 'fr',
  ger: 'de',
  deu: 'de',
  ita: 'it',
  dut: 'nl',
  nld: 'nl',
  jpn: 'ja',
  kor: 'ko',
  chi: 'zh',
  zho: 'zh',
  rus: 'ru',
  ara: 'ar',
  pol: 'pl',
  tur: 'tr',
  swe: 'sv',
  nor: 'no',
  dan: 'da',
  fin: 'fi',
  gre: 'el',
  ell: 'el',
  heb: 'he',
  hin: 'hi',
  rum: 'ro',
  ron: 'ro',
  hun: 'hu',
  cze: 'cs',
  ces: 'cs',
  ukr: 'uk',
  vie: 'vi',
  tha: 'th',
  ind: 'id',
  may: 'ms',
  msa: 'ms',
  bul: 'bg',
  hrv: 'hr',
  scr: 'hr',
  srp: 'sr',
  scc: 'sr',
  bos: 'bs',
  slo: 'sk',
  slk: 'sk',
  slv: 'sl',
  est: 'et',
  lav: 'lv',
  lit: 'lt',
  ice: 'is',
  isl: 'is',
  alb: 'sq',
  sqi: 'sq',
  mac: 'mk',
  mkd: 'mk',
  cat: 'ca',
  baq: 'eu',
  eus: 'eu',
  glg: 'gl',
  per: 'fa',
  fas: 'fa',
  ben: 'bn',
  tam: 'ta',
  tel: 'te',
  urd: 'ur',
  mal: 'ml',
  geo: 'ka',
  kat: 'ka',
  arm: 'hy',
  hye: 'hy',
  tgl: 'tl',
  fil: 'tl',
  khm: 'km',
  lao: 'lo',
  mon: 'mn',
  nep: 'ne',
  sin: 'si',
  swa: 'sw',
  afr: 'af',
  wel: 'cy',
  cym: 'cy',
  gle: 'ga',
  epo: 'eo',
  lat: 'la',
  nob: 'nb',
  nno: 'nn',
  zht: 'zh-Hant',
  zhs: 'zh-Hans',
  zhe: 'zh',
  spn: 'es',
  sea: 'es',
  'es-419': 'es',
  // Full names some addons send instead of codes.
  english: 'en',
  portuguese: 'pt',
  'portuguese (brazil)': 'pt-BR',
  'brazilian portuguese': 'pt-BR',
  'portuguese (portugal)': 'pt',
  'portuguese (br)': 'pt-BR',
  'portuguese - brazil': 'pt-BR',
  portugues: 'pt',
  'portugues (brasil)': 'pt-BR',
  'portugues (portugal)': 'pt',
  'portugues brasileiro': 'pt-BR',
  brasileiro: 'pt-BR',
  brazilian: 'pt-BR',
  ingles: 'en',
  'english (us)': 'en',
  'english (uk)': 'en',
  espanol: 'es',
  'portuguese-br': 'pt-BR',
  spanish: 'es',
  french: 'fr',
  german: 'de',
  italian: 'it',
};

export function normalizeLang(code: string): string {
  const c = code.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase().replace(/_/g, '-');
  if (c === 'pt-br' || c === 'pb' || c === 'ptbr' || c === 'por-br') return 'pt-BR';
  if (c === 'pt-pt') return 'pt';
  if (!c) return 'und';
  return ISO3_TO_2[c] ?? ISO3_TO_2[c.split('-')[0]!] ?? c.split('-')[0] ?? c;
}

/**
 * Language of a track inside the video, using its title where the tag is vague. Files
 * often tag both Portuguese tracks `por` and tell them apart only by title
 * ("Português europeu" vs "Português", which then means Brazilian).
 */
export function embeddedTrackLang(
  track: { lang: string; title: string | null },
  siblings: { lang: string; title: string | null }[],
): string {
  const lang = normalizeLang(track.lang);
  if (lang !== 'pt' && lang !== 'pt-BR') return track.lang;
  const t = track.title ?? '';
  if (/europ|portugal|\bpt[-_ ]?pt\b|\(pt\)/i.test(t)) return 'pt';
  if (/bra[sz]il|brasileir|\bpt[-_ ]?br\b/i.test(t)) return 'pt-BR';
  const hasEuropean = siblings.some(
    (s) =>
      s !== track &&
      normalizeLang(s.lang).startsWith('pt') &&
      /europ|portugal/i.test(s.title ?? ''),
  );
  return hasEuropean ? 'pt-BR' : track.lang;
}

export function languageName(code: string, uiLang: string): string {
  const norm = normalizeLang(code);
  try {
    const name = new Intl.DisplayNames([uiLang === 'pt' ? 'pt-PT' : 'en'], { type: 'language' }).of(
      norm,
    );
    return name ? name.charAt(0).toUpperCase() + name.slice(1) : code;
  } catch {
    return code;
  }
}

/** The languages looked for first, in the order they are tried: the app's, then the other. */
export const priorityLanguages = (uiLang: string): string[] =>
  uiLang === 'pt' ? ['pt', 'pt-BR', 'en'] : ['en', 'pt', 'pt-BR'];

/** Order: Portuguese (pt-PT before pt-BR) and English first, the app's language leading. */
export function languageRank(code: string, uiLang: string): number {
  const i = priorityLanguages(uiLang).indexOf(normalizeLang(code));
  return i < 0 ? 10 : i;
}
