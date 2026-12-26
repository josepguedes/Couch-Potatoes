import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { TMDB_REGION } from '@/i18n/i18n';
import { useI18n } from '@/i18n/i18n';
import { tomorrow } from '@/features/upcoming/release';
import type { Language } from '@/lib/database.types';
import { onPhone } from '@/lib/phone';
import { preloadImage } from '@/lib/preload';
import { tmdbGet, type Params } from './client';
import { heroImage } from './images';
import { isAnime } from './types';
import type {
  Genre,
  MediaKind,
  MediaSummary,
  MovieDetails,
  Paged,
  SeasonDetails,
  TvDetails,
} from './types';

const HOUR = 60 * 60 * 1000;

/** How often what is "new" is looked at again while the page stays open. */
export const LIVE_MS = 30 * 60 * 1000;

/** Single TMDB resource, cached per language. */
export function useTmdb<T>(
  path: string | null,
  params: Params = {},
  staleTime = HOUR,
  /** Ask again every so often (and when the tab is opened again), for lists that change. */
  refreshMs?: number,
) {
  const { lang } = useI18n();
  return useQuery({
    queryKey: ['tmdb', lang, path, params],
    queryFn: ({ signal }) => tmdbGet<T>(path!, lang, params, signal),
    enabled: path !== null,
    staleTime: refreshMs ? Math.min(staleTime, refreshMs) : staleTime,
    refetchInterval: refreshMs,
    refetchOnWindowFocus: refreshMs ? true : undefined,
  });
}

/**
 * Fetches a title's details when the pointer or focus rests on its poster, so its page is
 * already there on click. Returns handlers to spread on the link.
 */
export function usePrefetchTitle(kind: MediaKind, id: number, backdrop?: string | null) {
  const { lang } = useI18n();
  const queryClient = useQueryClient();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const fetchIt = () => {
    // Its big picture too: the page opens with it.
    if (!onPhone && backdrop) void preloadImage(heroImage({ backdrop_path: backdrop }));
    const path = `${kind}/${id}`;
    const params = kind === 'movie' ? MOVIE_PARAMS : TV_PARAMS;
    void queryClient.prefetchQuery({
      queryKey: ['tmdb', lang, path, params],
      queryFn: ({ signal }) => tmdbGet(path, lang, params, signal),
      staleTime: HOUR,
    });
  };
  const start = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(fetchIt, 120); // not for every poster the pointer crosses
  };
  const stop = () => clearTimeout(timer.current);
  useEffect(() => stop, []);
  return { onPointerEnter: start, onPointerLeave: stop, onFocus: start, onTouchStart: fetchIt };
}

/** Paged list with "load more". Drops people from multi-search results. */
/** `noAnime` keeps Japanese animation out of a list (it has its own section). */
export function useTmdbPaged(path: string | null, params: Params = {}, noAnime = false) {
  const { lang } = useI18n();
  return useInfiniteQuery({
    queryKey: ['tmdb-paged', lang, path, params],
    queryFn: ({ pageParam, signal }) =>
      tmdbGet<Paged<MediaSummary>>(path!, lang, { ...params, page: pageParam }, signal),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page < Math.min(last.total_pages, 500) ? last.page + 1 : undefined,
    enabled: path !== null,
    staleTime: HOUR,
    placeholderData: keepPreviousData,
    select: (data) => ({
      ...data,
      items: dedupe(data.pages.flatMap((p) => p.results)).filter(
        (m) => m.media_type !== 'person' && !(noAnime && isAnime(m)),
      ),
      total: data.pages[0]?.total_results ?? 0,
    }),
  });
}

/** Gets one TMDB resource (as useTmdb asks for it) before it is needed. */
export function prefetchTmdb(
  queryClient: QueryClient,
  lang: Language,
  path: string,
  params: Params = {},
): Promise<void> {
  return queryClient.prefetchQuery({
    queryKey: ['tmdb', lang, path, params],
    queryFn: ({ signal }) => tmdbGet(path, lang, params, signal),
    staleTime: HOUR,
  });
}

/** Gets the first page of a list (as useTmdbPaged asks for it) before its section is opened. */
export function prefetchPaged(
  queryClient: QueryClient,
  lang: Language,
  path: string,
  params: Params,
): Promise<void> {
  return queryClient.prefetchInfiniteQuery({
    queryKey: ['tmdb-paged', lang, path, params],
    queryFn: ({ pageParam, signal }: { pageParam: number; signal: AbortSignal }) =>
      tmdbGet<Paged<MediaSummary>>(path, lang, { ...params, page: pageParam }, signal),
    initialPageParam: 1,
    getNextPageParam: () => undefined,
    staleTime: HOUR,
  });
}

function dedupe(items: MediaSummary[]): MediaSummary[] {
  const seen = new Set<string>();
  return items.filter((m) => {
    const key = `${m.media_type ?? ''}:${m.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function useGenres(kind: MediaKind) {
  const query = useTmdb<{ genres: Genre[] }>(`genre/${kind}/list`, {}, 24 * HOUR);
  return { ...query, genres: query.data?.genres ?? [] };
}

// A computer shows a title's own lettering: it comes in the same request.
const LOGOS = onPhone ? '' : ',images';
const LANGUAGES = {
  include_video_language: 'pt,en,null',
  ...(onPhone ? {} : { include_image_language: 'pt,en' }),
};
export const MOVIE_PARAMS = {
  append_to_response: `credits,videos,recommendations,release_dates,external_ids${LOGOS}`,
  ...LANGUAGES,
};
export const TV_PARAMS = {
  append_to_response: `aggregate_credits,videos,recommendations,content_ratings,external_ids${LOGOS}`,
  ...LANGUAGES,
};

export function useMovie(id: number | null) {
  return useTmdb<MovieDetails>(id === null ? null : `movie/${id}`, MOVIE_PARAMS);
}

export function useTv(id: number | null, refreshMs?: number) {
  return useTmdb<TvDetails>(id === null ? null : `tv/${id}`, TV_PARAMS, HOUR, refreshMs);
}

export function useSeason(tvId: number, season: number | null) {
  return useTmdb<SeasonDetails>(season === null ? null : `tv/${tvId}/season/${season}`);
}

// ── Anime ─────────────────────────────────────────────────────────────────────
// TMDB has no anime category: Japanese-language animation is the usual definition.
export const ANIMATION_GENRE = 16;
export const animeParams = (extraGenre?: number | null): Params => ({
  with_genres: extraGenre ? `${ANIMATION_GENRE},${extraGenre}` : ANIMATION_GENRE,
  with_original_language: 'ja',
});

// ── Coming soon ───────────────────────────────────────────────────────────────
/** Discover params for titles not out yet (so no source to watch), most awaited first. */
export const upcomingParams = (kind: MediaKind): Params =>
  kind === 'movie'
    ? {
        'primary_release_date.gte': tomorrow(),
        sort_by: 'popularity.desc',
        region: TMDB_REGION,
      }
    : { 'first_air_date.gte': tomorrow(), sort_by: 'popularity.desc' };

// ── Home rows ─────────────────────────────────────────────────────────────────
export type RowDef = {
  id: string;
  path: string;
  params?: Params;
  kind: MediaKind;
  /** Posters show the release date (titles not out yet). */
  dateBadge?: boolean;
  titleKey:
    | 'home.trending'
    | 'home.nowPlaying'
    | 'home.upcoming'
    | 'home.popularSeries'
    | 'home.onTheAir'
    | 'home.anime'
    | 'anime.newSeasons'
    | 'anime.films'
    | 'home.topRated';
};

export const HOME_ROWS: RowDef[] = [
  { id: 'trending', path: 'trending/all/week', kind: 'movie', titleKey: 'home.trending' },
  {
    id: 'now',
    path: 'movie/now_playing',
    params: { region: TMDB_REGION },
    kind: 'movie',
    titleKey: 'home.nowPlaying',
  },
  {
    id: 'upcoming',
    path: 'discover/movie',
    params: upcomingParams('movie'),
    kind: 'movie',
    dateBadge: true,
    titleKey: 'home.upcoming',
  },
  { id: 'series', path: 'trending/tv/week', kind: 'tv', titleKey: 'home.popularSeries' },
  { id: 'onair', path: 'tv/on_the_air', kind: 'tv', titleKey: 'home.onTheAir' },
  {
    id: 'anime',
    path: 'discover/tv',
    params: { ...animeParams(), sort_by: 'popularity.desc' },
    kind: 'tv',
    titleKey: 'home.anime',
  },
  {
    id: 'animeNew',
    path: 'discover/tv',
    params: {
      ...animeParams(),
      'first_air_date.gte': `${new Date().getFullYear() - 1}-01-01`,
      sort_by: 'popularity.desc',
    },
    kind: 'tv',
    titleKey: 'anime.newSeasons',
  },
  {
    id: 'animeFilms',
    path: 'discover/movie',
    params: { ...animeParams(), sort_by: 'popularity.desc', 'vote_count.gte': 100 },
    kind: 'movie',
    titleKey: 'anime.films',
  },
  { id: 'top', path: 'movie/top_rated', kind: 'movie', titleKey: 'home.topRated' },
];
