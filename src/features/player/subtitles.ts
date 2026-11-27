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
  for (const block of text.split(/\n{2,}/)) {
    const lines = block.split('\n').filter((l) => l.trim() !== '');
    const timingIdx = lines.findIndex((l) => l.includes('-->'));
    if (timingIdx < 0) continue;
    const [a, b] = lines[timingIdx]!.split('-->');
    const start = toSeconds(a ?? '');
    const end = toSeconds(b ?? '');
    if (start === null || end === null || end <= start) continue;
    const body = lines
      .slice(timingIdx + 1)
      .join('\n')
      .replace(/<[^>]+>/g, '') // <i>, <b>, <font …>, VTT voice tags
      .replace(/\{\\[^}]*\}/g, '') // {\an8} style codes
      .trim();
    if (body) cues.push({ start, end, text: body });
  }
  return cues.sort((x, y) => x.start - y.start);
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
export function decodeSubtitleBytes(buf: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder('windows-1252').decode(buf);
  }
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
  const get = async (u: string): Promise<SubtitleFile> => {
    // A host that never answers must not stall the whole list. Tracks inside the video are
    // read by our own server, which can take a while on a torrent: those get longer.
    const limit = AbortSignal.timeout(isEmbeddedSubtitleUrl(u) ? 120_000 : 10_000);
    const res = await fetch(u, { signal: signal ? AbortSignal.any([signal, limit]) : limit });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const cues = parseSubtitles(decodeSubtitleBytes(await res.arrayBuffer()));
    const complete = res.headers.get('X-Subtitle-Complete') !== '0';
    // An empty, finished file is as good as a failed one: let the player try another.
    if (!cues.length && complete) throw new Error('No subtitles in the file');
    return { cues, complete };
  };
  try {
    return await get(url);
  } catch (err) {
    // Blocked by CORS or odd encoding: let the streaming server fetch and convert it.
    if (!serverUrl || signal?.aborted || isEmbeddedSubtitleUrl(url)) throw err;
    if (err instanceof Error && err.message === 'No subtitles in the file') throw err;
    return get(subtitleProxyUrl(serverUrl, url));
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
  batch = 3,
): Promise<SubtitlePick> {
  let loose: SubtitlePick | null = null;
  let partial: SubtitlePick | null = null;
  let pending: SubtitlePick | null = null;
  const list = urls.slice(0, MAX_SUBTITLE_TRIES);
  for (let i = 0; i < list.length; i += batch) {
    const group = list.slice(i, i + batch);
    const results = await Promise.allSettled(group.map(load));
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    for (const [j, r] of results.entries()) {
      if (r.status !== 'fulfilled') continue;
      const pick = { url: group[j]!, file: r.value };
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
  }
  const best = loose ?? partial ?? pending;
  if (!best) throw new Error('No working subtitles');
  return best;
}

// ─── Timing (speed and offset) ────────────────────────────────────────────────
// A file timed for another release drifts: one made for a 23.976 fps copy runs about
// 4% slow on a 25 fps (PAL) copy, so the gap grows minute by minute and no fixed delay
// fixes it. Cue time × scale + offset = video time.

export type Timing = { scale: number; offset: number };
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
export const cueTime = (videoTime: number, timing: Timing, delay = 0) =>
  (videoTime - delay - timing.offset) / timing.scale;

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
  'portuguese-br': 'pt-BR',
  spanish: 'es',
  french: 'fr',
  german: 'de',
  italian: 'it',
};

export function normalizeLang(code: string): string {
  const c = code.trim().toLowerCase().replace('_', '-');
  if (c === 'pt-br' || c === 'pb') return 'pt-BR';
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

/** Order: the app language first (pt-PT before pt-BR), then English, then the rest. */
export function languageRank(code: string, uiLang: string): number {
  const n = normalizeLang(code);
  if (uiLang === 'pt') {
    if (n === 'pt') return 0;
    if (n === 'pt-BR') return 1;
    if (n === 'en') return 2;
  } else if (n === 'en') {
    return 0;
  }
  return 10;
}
