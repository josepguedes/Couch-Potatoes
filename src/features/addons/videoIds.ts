/**
 * Every id an addon may know a video by. The app starts from TMDB's IMDb id and numbering;
 * addons (like Stremio) use Cinemeta's, and the two differ for some titles and many series.
 * When the first id finds nothing, these are the others to try.
 */
import { tmdbGet } from '@/lib/tmdb/client';
import type { Language } from '@/lib/database.types';
import type { MediaKind, SeasonDetails } from '@/lib/tmdb/types';
import { findImdbId } from './cinemeta';
import { mapEpisode, type EpisodeRef, type MetaVideo, type WantedEpisode } from './episodeMap';
import { addonGet, videoId } from './stremio';

export type TitleRef = {
  kind: MediaKind;
  imdbId: string;
  tmdbId: number;
  names: string[];
  year: number | null;
};

export type IdDeps = {
  findImdb: (
    names: string[],
    kind: MediaKind,
    year: number | null,
    s?: AbortSignal,
  ) => Promise<string | null>;
  videos: (imdbId: string, s?: AbortSignal) => Promise<MetaVideo[]>;
  episode: (
    tmdbId: number,
    ep: EpisodeRef,
    lang: Language,
    s?: AbortSignal,
  ) => Promise<WantedEpisode | null>;
};

const memo = <T>(cache: Map<string, Promise<T>>, key: string, make: () => Promise<T>) => {
  let p = cache.get(key);
  if (!p) {
    p = make();
    cache.set(key, p);
    p.catch(() => cache.delete(key));
  }
  return p;
};

const imdbCache = new Map<string, Promise<string | null>>();
const videosCache = new Map<string, Promise<MetaVideo[]>>();
const episodeCache = new Map<string, Promise<WantedEpisode | null>>();

const realDeps: IdDeps = {
  findImdb: (names, kind, year, s) =>
    memo(imdbCache, `${kind}|${names.join('|')}|${year}`, () => findImdbId(names, kind, year, s)),
  videos: (imdbId, s) =>
    memo(videosCache, imdbId, async () => {
      const meta = (await addonGet(
        `https://v3-cinemeta.strem.io/meta/series/${imdbId}.json`,
        s,
      )) as {
        meta?: { videos?: Record<string, unknown>[] };
      };
      return (meta.meta?.videos ?? []).flatMap((v): MetaVideo[] =>
        Number.isInteger(v.season) && Number.isInteger(v.episode)
          ? [
              {
                season: v.season as number,
                episode: v.episode as number,
                released: typeof v.released === 'string' ? v.released : null,
                name: typeof v.name === 'string' ? v.name : '',
              },
            ]
          : [],
      );
    }),
  episode: (tmdbId, ep, lang, s) =>
    memo(episodeCache, `${tmdbId}:${ep.season}:${ep.episode}:${lang}`, async () => {
      const season = await tmdbGet<SeasonDetails>(`tv/${tmdbId}/season/${ep.season}`, lang, {}, s);
      const found = season.episodes.find((e) => e.episode_number === ep.episode);
      return found
        ? { ...ep, air_date: found.air_date, name: found.name }
        : { ...ep, air_date: null, name: null };
    }),
};

/**
 * The other video ids to try for this movie or episode (the one the app asked first is not
 * repeated): Cinemeta's IMDb id when it differs from TMDB's, and the episode under
 * Cinemeta's numbering when that differs from TMDB's.
 */
export async function alternativeVideoIds(
  ref: TitleRef,
  ep: EpisodeRef | null,
  lang: Language,
  signal?: AbortSignal,
  deps: IdDeps = realDeps,
): Promise<string[]> {
  const first = videoId(ref.imdbId, ep ?? undefined);
  const other = await deps.findImdb(ref.names, ref.kind, ref.year, signal).catch(() => null);
  const imdbIds = [ref.imdbId, ...(other && other !== ref.imdbId ? [other] : [])];

  const out: string[] = [];
  if (ref.kind === 'movie' || !ep) {
    out.push(...imdbIds.slice(1));
  } else {
    const want = await deps.episode(ref.tmdbId, ep, lang, signal).catch(() => null);
    for (const [i, id] of imdbIds.entries()) {
      // The other IMDb id with TMDB's own numbering.
      if (i > 0) out.push(videoId(id, ep));
      const mapped = want
        ? mapEpisode(want, await deps.videos(id, signal).catch(() => [])) // null: same numbering
        : null;
      if (mapped) out.push(videoId(id, mapped));
    }
  }
  return [...new Set(out)].filter((id) => id !== first);
}

/** The same question asked from several places (streams, subtitles) is answered once. */
export function makeAlternatives(ref: TitleRef, ep: EpisodeRef | null, lang: Language) {
  let answer: Promise<string[]> | null = null;
  return (signal?: AbortSignal): Promise<string[]> => {
    answer ??= alternativeVideoIds(ref, ep, lang, signal).catch(() => {
      answer = null;
      return [];
    });
    return answer;
  };
}
