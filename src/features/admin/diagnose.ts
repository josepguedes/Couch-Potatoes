/**
 * Title check: why does the site say a movie or episode has no source or no subtitles when
 * Stremio has them? Runs the same steps the player runs, reports what each one found, and
 * names the likely cause. Nothing here shows an addon's URL: it can contain a debrid key.
 */
import { findImdbId } from '@/features/addons/cinemeta';
import {
  addonGet,
  parseStreams,
  parseSubtitleList,
  resourceUrl,
  stremioType,
  supports,
  videoId,
} from '@/features/addons/stremio';
import { checkServer, getServerUrl } from '@/features/addons/streamingServer';
import { getFailed } from '@/features/player/cache';
import { mediaSupport, estimateBandwidth } from '@/features/player/device';
import {
  isPlayable,
  isUncachedDebrid,
  rankStreams,
  streamLabel,
  type Candidate,
} from '@/features/player/ranking';
import { OPENSUBTITLES_MANIFEST, subtitleAddonUrls } from '@/features/player/streams';
import { fetchSubtitles, fitsDuration, normalizeLang } from '@/features/player/subtitles';
import type { Addon, Language } from '@/lib/database.types';
import { tmdbGet } from '@/lib/tmdb/client';
import {
  dateOf,
  titleOf,
  yearOf,
  type MediaKind,
  type MovieDetails,
  type TvDetails,
} from '@/lib/tmdb/types';

export type Level = 'ok' | 'warn' | 'fail';

export type StreamsReport = {
  name: string;
  ms: number | null;
  error: string | null;
  total: number;
  direct: number;
  torrent: number;
  external: number;
  sample: string[];
};

export type SubsReport = {
  name: string;
  ms: number | null;
  error: string | null;
  total: number;
  langs: { lang: string; n: number }[];
};

export type LangTest = {
  lang: string;
  listed: number;
  tested: number;
  usable: number;
  error: string | null;
};

export type StreamsCode =
  'no_imdb' | 'no_addons' | 'all_failed' | 'none_found' | 'none_playable' | 'ok';
export type SubsCode = 'subs_none' | 'subs_lang_missing' | 'subs_unusable' | 'subs_ok';

export type Diagnosis = {
  title: string;
  year: string;
  releaseDate: string;
  released: boolean;
  tmdbImdb: string | null;
  foundImdb: string | null;
  imdbUsed: string | null;
  videoId: string | null;
  serverAvailable: boolean;
  streams: StreamsReport[];
  ranking: {
    total: number;
    playable: number;
    top: { label: string; kind: string; note: string }[];
  };
  subs: SubsReport[];
  langTests: LangTest[];
  streamsVerdict: StreamsCode;
  subsVerdict: SubsCode;
};

// ─── Verdicts (pure) ──────────────────────────────────────────────────────────

export function explainStreams(f: {
  imdb: string | null;
  supporting: number;
  reports: Pick<StreamsReport, 'error' | 'total'>[];
  playable: number;
}): StreamsCode {
  if (!f.imdb) return 'no_imdb';
  if (f.supporting === 0) return 'no_addons';
  if (f.reports.every((r) => r.error)) return 'all_failed';
  const total = f.reports.reduce((n, r) => n + r.total, 0);
  if (total === 0) return 'none_found';
  return f.playable > 0 ? 'ok' : 'none_playable';
}

export function explainSubs(f: { total: number; tests: LangTest[] }): SubsCode {
  if (f.total === 0) return 'subs_none';
  if (f.tests.every((t) => t.listed === 0)) return 'subs_lang_missing';
  return f.tests.some((t) => t.usable > 0) ? 'subs_ok' : 'subs_unusable';
}

/** Languages worth checking: the app's, its Brazilian variant, and English. */
export const wantedLangs = (lang: Language): string[] =>
  lang === 'pt' ? ['pt', 'pt-BR', 'en'] : ['en'];

// ─── Run ──────────────────────────────────────────────────────────────────────

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 120);
const firstLine = (s: string | null) => (s ?? '').split('\n')[0]!.trim();

export async function runDiagnosis(input: {
  kind: MediaKind;
  tmdbId: number;
  season: number;
  episode: number;
  addons: Addon[];
  lang: Language;
}): Promise<Diagnosis> {
  const { kind, addons } = input;
  const details = await tmdbGet<MovieDetails | TvDetails>(`${kind}/${input.tmdbId}`, input.lang, {
    append_to_response: 'external_ids',
  });
  const tmdbImdb =
    (kind === 'movie'
      ? (details as MovieDetails).imdb_id
      : (details as TvDetails).external_ids?.imdb_id) ?? null;
  const title = titleOf(details);
  const year = yearOf(details);
  const foundImdb = await findImdbId(
    [title, details.original_title ?? details.original_name ?? ''],
    kind,
    Number(year) || null,
  ).catch(() => null);
  const imdbUsed = tmdbImdb ?? foundImdb;
  const ep = kind === 'tv' ? { season: input.season, episode: input.episode } : undefined;
  const id = imdbUsed ? videoId(imdbUsed, ep) : null;
  const type = stremioType(kind);
  const releaseDate = dateOf(details);
  const serverAvailable = await checkServer(getServerUrl()).catch(() => false);
  const runtimeMin =
    kind === 'movie'
      ? (details as MovieDetails).runtime
      : (details as TvDetails).episode_run_time?.[0];

  // Sources
  const streams: StreamsReport[] = [];
  const candidates: Candidate[] = [];
  const supporting = id ? addons.filter((a) => supports(a.manifest, 'stream', type, id)) : [];
  await Promise.all(
    supporting.map(async (a) => {
      const t0 = performance.now();
      const r: StreamsReport = {
        name: a.name,
        ms: null,
        error: null,
        total: 0,
        direct: 0,
        torrent: 0,
        external: 0,
        sample: [],
      };
      try {
        const parsed = parseStreams(
          await addonGet(resourceUrl(a.manifest_url, 'stream', type, id!)),
        );
        r.total = parsed.length;
        for (const s of parsed) r[s.kind]++;
        r.sample = parsed
          .slice(0, 3)
          .map((s) => `${firstLine(s.name)} · ${firstLine(s.title)}`.slice(0, 110));
        candidates.push(...parsed.map((s): Candidate => ({ ...s, source: a.name })));
      } catch (e) {
        r.error = msg(e);
      }
      r.ms = Math.round(performance.now() - t0);
      streams.push(r);
    }),
  );
  const ranked = rankStreams(candidates, {
    bandwidthMbps: estimateBandwidth(),
    ...mediaSupport(),
    serverAvailable,
    runtimeMin: runtimeMin ?? null,
    failed: getFailed(),
  });
  const playable = ranked.filter(isPlayable).length;

  // Subtitles
  const subUrls = id ? subtitleAddonUrls(addons, type, id) : [];
  const subs: SubsReport[] = [];
  const allSubs: { url: string; lang: string }[] = [];
  await Promise.all(
    subUrls.map(async (u) => {
      const t0 = performance.now();
      const known = addons.find((a) => a.manifest_url === u);
      const r: SubsReport = {
        name: known?.name ?? (u === OPENSUBTITLES_MANIFEST ? 'OpenSubtitles v3' : 'Subtitles'),
        ms: null,
        error: null,
        total: 0,
        langs: [],
      };
      try {
        const list = parseSubtitleList(
          ((await addonGet(resourceUrl(u, 'subtitles', type, id!))) as { subtitles?: unknown })
            ?.subtitles,
        );
        r.total = list.length;
        const byLang = new Map<string, number>();
        for (const s of list) {
          const l = normalizeLang(s.lang);
          byLang.set(l, (byLang.get(l) ?? 0) + 1);
          allSubs.push({ url: s.url, lang: l });
        }
        r.langs = [...byLang].map(([lang, n]) => ({ lang, n })).sort((a, b) => b.n - a.n);
      } catch (e) {
        r.error = msg(e);
      }
      r.ms = Math.round(performance.now() - t0);
      subs.push(r);
    }),
  );
  const langTests: LangTest[] = [];
  for (const lang of wantedLangs(input.lang)) {
    const files = allSubs.filter((s) => s.lang === lang);
    const t: LangTest = { lang, listed: files.length, tested: 0, usable: 0, error: null };
    for (const f of files.slice(0, 3)) {
      t.tested++;
      try {
        const file = await fetchSubtitles(f.url, serverAvailable ? getServerUrl() : null);
        if (file.cues.length && fitsDuration(file.cues, (runtimeMin ?? 0) * 60)) t.usable++;
      } catch (e) {
        t.error ??= msg(e);
      }
    }
    langTests.push(t);
  }

  return {
    title,
    year,
    releaseDate,
    released: !releaseDate || releaseDate <= new Date().toISOString().slice(0, 10),
    tmdbImdb,
    foundImdb,
    imdbUsed,
    videoId: id,
    serverAvailable,
    streams,
    ranking: {
      total: ranked.length,
      playable,
      top: ranked.slice(0, 5).map((s) => ({
        label: `${streamLabel(s.info)} · ${firstLine(s.name)}`.slice(0, 100),
        kind: s.kind,
        note: !isPlayable(s)
          ? s.kind === 'torrent' && !serverAvailable
            ? 'torrent, no streaming server'
            : 'not playable here'
          : isUncachedDebrid(s, s.info)
            ? 'not cached yet'
            : s.info.dubbed
              ? 'dubbed'
              : '',
      })),
    },
    subs,
    langTests,
    streamsVerdict: explainStreams({
      imdb: imdbUsed,
      supporting: supporting.length,
      reports: streams,
      playable,
    }),
    subsVerdict: explainSubs({ total: subs.reduce((n, s) => n + s.total, 0), tests: langTests }),
  };
}
