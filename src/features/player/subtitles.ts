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
    const res = await fetch(u, { signal });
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
    return get(subtitleProxyUrl(serverUrl, url));
  }
}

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
