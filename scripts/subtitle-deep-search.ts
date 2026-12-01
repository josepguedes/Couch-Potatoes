/**
 * Deep subtitle search: why does a title have (or not have) subtitles?
 *
 *   npm run subs -- tt0944947 --season 1 --episode 1 --lang pt,en --runtime 60
 *   npm run subs -- tt1375666 --lang pt --file "Inception.2010.1080p.BluRay.x264-SPARKS.mkv"
 *
 * Asks every subtitle addon (OpenSubtitles plus the ones given), repeating the ones that
 * fail, then downloads the best files per language and checks they really parse and fit
 * the video's length. Uses the same code as the player.
 *
 * Options
 *   --season N --episode N   one episode of a series
 *   --lang pt,pt-BR,en       languages to check (default: pt,pt-BR,en)
 *   --runtime MIN            video length in minutes, to check a file fits
 *   --file NAME              release file name, to rank subtitles made for it first
 *   --hash H --size BYTES    OpenSubtitles hash / size of the file, to find exact matches
 *   --addon URL              extra subtitle addon manifest (repeatable, or SUBTITLE_ADDONS)
 *   --verify N               files to download per language (default 5)
 *   --json                   machine-readable output
 */
import { parseArgs } from 'node:util';
import { OPENSUBTITLES_MANIFEST, searchSubtitles } from '../src/features/player/subtitleSearch.ts';
import { scoreSubtitle } from '../src/features/player/subtitleMatch.ts';
import {
  decodeSubtitleBytes,
  fitsDuration,
  normalizeLang,
  parseSubtitles,
} from '../src/features/player/subtitles.ts';
import { videoId } from '../src/features/addons/stremio.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    season: { type: 'string' },
    episode: { type: 'string' },
    lang: { type: 'string', default: 'pt,pt-BR,en' },
    runtime: { type: 'string' },
    file: { type: 'string' },
    hash: { type: 'string' },
    size: { type: 'string' },
    addon: { type: 'string', multiple: true, default: [] },
    verify: { type: 'string', default: '5' },
    json: { type: 'boolean', default: false },
  },
});

const imdb = positionals[0];
if (!imdb || !/^tt\d+$/.test(imdb)) {
  console.error(
    'Usage: npm run subs -- <imdb id, e.g. tt1375666> [--season N --episode N] [--lang pt,en] …',
  );
  process.exit(2);
}
const episode =
  values.season && values.episode
    ? { season: +values.season, episode: +values.episode }
    : undefined;
const type = episode ? 'series' : 'movie';
const id = videoId(imdb, episode);
const langs = values.lang!.split(',').map((l) => normalizeLang(l));
const runtimeSec = values.runtime ? +values.runtime * 60 : 0;
const addons = [
  ...new Set([
    OPENSUBTITLES_MANIFEST,
    ...(values.addon ?? []),
    ...(process.env.SUBTITLE_ADDONS ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  ]),
];

const match =
  values.hash || values.size || values.file
    ? { hash: values.hash, size: values.size ? +values.size : null, filename: values.file }
    : null;

const t0 = Date.now();
const { subs, reports } = await searchSubtitles(addons, type, id, match, { retries: 2 });

type Check = {
  url: string;
  lang: string;
  matchedFile: boolean;
  ok: boolean;
  cues: number;
  lastEnd: number;
  fits: boolean | null;
  note: string;
};
const verifyN = Math.max(1, +values.verify!);
const byLang: Record<string, { listed: number; checked: Check[]; usable: number }> = {};

for (const lang of langs) {
  const candidates = subs
    .filter((s) => normalizeLang(s.lang) === lang)
    .map((s) => ({ s, m: scoreSubtitle(s, { fileName: values.file }) }))
    .sort((a, b) => b.m.score - a.m.score);
  const checked: Check[] = [];
  for (const { s, m } of candidates.slice(0, verifyN)) {
    const c: Check = {
      url: s.url,
      lang,
      matchedFile: m.synced,
      ok: false,
      cues: 0,
      lastEnd: 0,
      fits: null,
      note: '',
    };
    try {
      const res = await fetch(s.url, { signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const cues = parseSubtitles(decodeSubtitleBytes(await res.arrayBuffer()));
      c.cues = cues.length;
      c.lastEnd = Math.round(cues.reduce((mx, q) => Math.max(mx, q.end), 0));
      c.ok = cues.length > 0;
      if (!c.ok) c.note = 'empty or unreadable';
      if (c.ok && runtimeSec) {
        c.fits = fitsDuration(cues, runtimeSec);
        if (!c.fits) c.note = 'does not fit the video length';
      }
    } catch (e) {
      c.note = e instanceof Error ? e.message : String(e);
    }
    checked.push(c);
  }
  byLang[lang] = {
    listed: candidates.length,
    checked,
    usable: checked.filter((c) => c.ok && c.fits !== false).length,
  };
}

const languagesListed = Object.entries(
  subs.reduce<Record<string, number>>((acc, s) => {
    const l = normalizeLang(s.lang);
    acc[l] = (acc[l] ?? 0) + 1;
    return acc;
  }, {}),
).sort((a, b) => b[1] - a[1]);

const out = {
  id,
  type,
  tookMs: Date.now() - t0,
  total: subs.length,
  addons: reports,
  languagesListed,
  byLang,
};
if (values.json) {
  console.log(JSON.stringify(out, null, 2));
} else {
  const short = (u: string) => u.replace(/^https?:\/\//, '').slice(0, 48);
  console.log(
    `\n${id} (${type}) · ${subs.length} subtitles in ${(out.tookMs / 1000).toFixed(1)} s\n`,
  );
  console.log('Addons');
  for (const r of reports) {
    console.log(
      `  ${r.error ? '✗' : '✓'} ${short(r.url).padEnd(48)} ${String(r.count).padStart(4)} listed · ${r.requests} req · ${r.ms} ms${r.error ? ` · ${r.error}` : ''}`,
    );
  }
  console.log(
    `\nLanguages listed: ${languagesListed.map(([l, n]) => `${l} ${n}`).join(', ') || 'none'}\n`,
  );
  for (const [lang, r] of Object.entries(byLang)) {
    console.log(`${lang}: ${r.listed} listed, ${r.usable}/${r.checked.length} checked are usable`);
    for (const c of r.checked) {
      console.log(
        `  ${c.ok && c.fits !== false ? '✓' : '✗'} ${c.cues} cues, ends ${c.lastEnd}s${c.matchedFile ? ' · matches file' : ''}${c.note ? ` · ${c.note}` : ''}\n      ${c.url}`,
      );
    }
  }
  const first = langs.find((l) => (byLang[l]?.usable ?? 0) > 0);
  console.log(`\nWould be picked first: ${first ?? 'nothing usable in the languages asked'}\n`);
}
process.exit(Object.values(byLang).some((r) => r.usable > 0) ? 0 : 1);
