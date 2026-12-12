/**
 * Which subtitles are made for the file being played (and so in sync with it), and
 * which sources have such subtitles in the viewer's language.
 *
 * In sync, from most to least certain:
 *  - a track inside the video file;
 *  - subtitles the stream addon sent with this stream;
 *  - an OpenSubtitles hash match (uploaded for this exact file);
 *  - a subtitle uploaded for the same release (same group and source, e.g.
 *    "…1080p.WEB-DL…-NTb" for "…720p.WEB-DL…-NTb"): resolution doesn't change timing.
 */
import type { StreamSubtitle } from '@/features/addons/stremio';
import { normalizeLang } from './subtitles';

// ─── Release names ────────────────────────────────────────────────────────────

type Release = {
  /** Release group ("ntb", "yts"…), null when the name doesn't end in one. */
  group: string | null;
  /** Source family: timing is shared within one (a WEB-DL and a WEBRip usually match). */
  source: 'bluray' | 'web' | 'hdtv' | 'dvd' | 'cam' | null;
  /** Cuts that change timing. */
  editions: Set<string>;
};

const SOURCE: [RegExp, Release['source']][] = [
  [/\b(blu-?ray|bd-?rip|br-?rip|bdremux|bd25|bd50|remux)\b/, 'bluray'],
  [/\b(web-?dl|web-?rip|web|amzn|nf|dsnp|hmax|atvp|itunes)\b/, 'web'],
  [/\b(hdtv|pdtv|sdtv|tvrip)\b/, 'hdtv'],
  [/\b(dvd-?rip|dvd-?scr|dvd5|dvd9|dvd)\b/, 'dvd'],
  [/\b(cam|hdcam|ts|telesync|hdts|tc|telecine)\b/, 'cam'],
];
const EDITIONS: [RegExp, string][] = [
  [/\bextended\b/, 'extended'],
  [/\b(directors?\.?cut|dc)\b/, 'directors'],
  [/\bunrated\b/, 'unrated'],
  [/\btheatrical\b/, 'theatrical'],
  [/\b(imax)\b/, 'imax'],
];
/** Words that end release names but aren't groups. */
const NOT_GROUP =
  /^(srt|sub|subs|eng|en|pt|por|pob|ptbr|br|x264|x265|h264|h265|hevc|avc|aac|ac3|dts|mkv|mp4|avi|\d{3,4}p|web|webrip|webdl|bluray|hdtv|cd\d|part\d|forced|sdh|hi|cc)$/;

const releases = new Map<string, Release>();

/** Remembered: a list of hundreds of sources and subtitles repeats the same names. */
export function parseRelease(name: string | null | undefined): Release {
  const key = name ?? '';
  let r = releases.get(key);
  if (!r) {
    r = readRelease(key);
    if (releases.size > 4000) releases.clear();
    releases.set(key, r);
  }
  return r;
}

function readRelease(name: string): Release {
  const text = (name ?? '')
    .toLowerCase()
    .replace(/\.(srt|sub|ass|ssa|vtt|mkv|mp4|avi|m4v|webm|ts)$/g, '')
    .replace(/[[\]()]/g, ' ');
  const source = SOURCE.find(([re]) => re.test(text.replace(/[._]/g, ' ')))?.[1] ?? null;
  const editions = new Set(
    EDITIONS.filter(([re]) => re.test(text.replace(/[._]/g, ' '))).map(([, e]) => e),
  );
  // "Movie.2020.1080p.WEB-DL.DDP5.1.H.264-NTb" → "ntb"; tolerate ".eng"/".pt-br" after it.
  let group: string | null = null;
  // Language / flag suffixes come after the group ("…-SPARKS.pt-br"): look from the end.
  const parts = text.split('-');
  for (let i = parts.length - 1; i > 0 && !group; i--) {
    const words = parts[i]!.split(/[ ._]/).filter(Boolean);
    const g = words.find((w) => !NOT_GROUP.test(w) && /^[a-z0-9]{1,15}$/.test(w));
    if (g && !/^\d+$/.test(g)) group = g;
  }
  if (!group && /\b(yts|yify)\b/.test(text)) group = 'yts';
  if (!group && /\brarbg\b/.test(text)) group = 'rarbg';
  return { group, source, editions };
}

const sameSet = (a: Set<string>, b: Set<string>) =>
  a.size === b.size && [...a].every((x) => b.has(x));

// ─── Scoring ──────────────────────────────────────────────────────────────────

export type VideoFile = {
  /** File name of the video (or the stream's filename hint). */
  fileName?: string | null;
  /** Video frame rate, when the server read it. */
  fps?: number | null;
};

export type SubtitleSource = StreamSubtitle & {
  inFile?: boolean;
  forced?: boolean;
  /** Sent by the stream addon with this stream. */
  fromStream?: boolean;
};

export type SubtitleMatch = { score: number; synced: boolean };

const sameFps = (a: number, b: number) => Math.abs(a - b) < 0.06;

/** How likely `sub` is to be in sync with `video` (higher is better). */
export function scoreSubtitle(sub: SubtitleSource, video: VideoFile): SubtitleMatch {
  if (sub.inFile) return { score: 100, synced: true };
  if (sub.match === 'hash') return { score: 95, synced: true };
  if (sub.fromStream) return { score: 90, synced: true };

  let score = 0;
  const v = parseRelease(video.fileName);
  const s = parseRelease(sub.fileName);
  const sameGroup = Boolean(v.group && s.group && v.group === s.group);
  const sameSource = Boolean(v.source && s.source && v.source === s.source);
  if (sameGroup) score += 40;
  if (sameSource) score += 20;
  else if (v.source && s.source) score -= 15;
  if (video.fileName && !sameSet(v.editions, s.editions)) score -= 30;
  if (video.fps && sub.fps) score += sameFps(video.fps, sub.fps) ? 15 : -5;
  // Same group and source is the same release; same group and frame rate nearly so.
  const sameCut = !video.fileName || sameSet(v.editions, s.editions);
  const synced =
    sameGroup &&
    sameCut &&
    (sameSource || Boolean(video.fps && sub.fps && sameFps(video.fps, sub.fps)));
  return { score: synced ? Math.max(score, 60) : Math.min(score, 59), synced };
}

/**
 * Speed fix from frame rates alone: a file timed at 23.976 fps on a 25 fps video
 * needs its times × 23.976/25. Null when they match or either is unknown.
 */
export function fpsScale(subFps: number | undefined, videoFps: number | null | undefined) {
  if (!subFps || !videoFps || sameFps(subFps, videoFps)) return null;
  const scale = subFps / videoFps;
  // Only the usual conversions (film ↔ PAL ↔ 24): anything else is a wrong label.
  return scale > 0.94 && scale < 1.06 ? scale : null;
}

// ─── Sources ──────────────────────────────────────────────────────────────────

const matchesLang = (subLang: string, lang: string) => {
  const n = normalizeLang(subLang);
  return n === lang || n.startsWith(`${lang}-`) || lang.startsWith(`${n}-`);
};

/**
 * Does a source have subtitles in `lang` that are in sync with it?
 * `subs` are the addon subtitles (hash-matched ones for this source when known);
 * `embedded` the languages of the tracks inside its file.
 */
export function sourceHasSynced(
  lang: string,
  src: {
    streamSubs?: StreamSubtitle[];
    embedded?: string[];
    subs?: StreamSubtitle[];
    video: VideoFile;
  },
): boolean {
  if (src.embedded?.some((l) => matchesLang(l, lang))) return true;
  if (src.streamSubs?.some((s) => matchesLang(s.lang, lang))) return true;
  return Boolean(
    src.subs?.some((s) => matchesLang(s.lang, lang) && scoreSubtitle(s, src.video).synced),
  );
}

/** Flags and words addons put in stream titles for subtitle / audio languages. */
const LANG_HINTS: Record<string, RegExp> = {
  pt: /🇵🇹|\b(pt-?pt|portugu[eê]s|por|legendado|legendas?)\b/i,
  'pt-BR': /🇧🇷|\b(pt-?br|dublado|legendado|nacional)\b/i,
  en: /🇬🇧|🇺🇸|\b(eng|english)\b/i,
  es: /🇪🇸|🇲🇽|\b(spa|esp|spanish|español|castellano|latino)\b/i,
  fr: /🇫🇷|\b(fre|fra|french|français|vostfr)\b/i,
};

/** The stream's title hints at subtitles in `lang` (or several, "multi-sub"). */
export function streamMentions(
  s: { name?: string | null; title?: string | null; filename?: string | null },
  lang: string,
): boolean {
  const text = [s.name, s.title, s.filename].filter(Boolean).join(' ');
  if (/\bmulti[- .]?subs?\b|\bmulti\b/i.test(text)) return true;
  const re = LANG_HINTS[lang] ?? LANG_HINTS[lang.split('-')[0]!];
  return Boolean(re?.test(text));
}
