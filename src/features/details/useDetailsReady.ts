import { useEnabledAddons } from '@/features/addons/hooks';
import { useMyProgress, useWatchlist } from '@/features/library/hooks';
import { useImagesReady, usePageReady, type ImageSource } from '@/lib/preload';
import { useSeason } from '@/lib/tmdb/hooks';
import { posterImage, tmdbImage } from '@/lib/tmdb/images';
import type { MediaKind, MovieDetails, TvDetails } from '@/lib/tmdb/types';
import { useImdbRatingQuery } from './useImdbRating';

/**
 * Everything the title page shows when it opens: the pictures at the top, the cast, the
 * first episodes, the IMDb score, the Play and Watch-later buttons and the first
 * recommendations.
 */
export function useDetailsReady(
  details: MovieDetails | TvDetails,
  kind: MediaKind,
  header: (ImageSource | string | null)[],
): boolean {
  const tv = kind === 'tv' ? (details as TvDetails) : null;
  const movie = kind === 'movie' ? (details as MovieDetails) : null;

  const progress = useMyProgress();
  const watchlist = useWatchlist();
  const addons = useEnabledAddons();

  // The season the episode list opens on (the same choice it makes).
  const seen = progress.data?.find((p) => p.tmdb_id === details.id && p.media_type === kind);
  const season = tv
    ? (seen?.season ??
      [...tv.seasons]
        .sort((a, b) => (a.season_number || 9999) - (b.season_number || 9999))
        .find((s) => s.season_number > 0)?.season_number ??
      tv.seasons[0]?.season_number ??
      null)
    : null;
  const episodes = useSeason(tv?.id ?? 0, progress.isPending ? null : season);

  const imdbId = movie?.imdb_id ?? details.external_ids?.imdb_id;
  const imdb = useImdbRatingQuery(imdbId);

  const cast = movie?.credits?.cast ?? tv?.aggregate_credits?.cast ?? [];
  const images = useImagesReady([
    ...header,
    ...cast.slice(0, 10).map((p) => tmdbImage(p.profile_path, 'w185')),
    ...(episodes.data?.episodes.slice(0, 4).map((e) => tmdbImage(e.still_path, 'w300')) ?? []),
    ...(details.recommendations?.results.slice(0, 6).map(posterImage) ?? []),
  ]);

  const ready =
    images &&
    !progress.isPending &&
    !watchlist.isPending &&
    !addons.isPending &&
    (season === null || !episodes.isPending) &&
    (!imdbId || !imdb.isPending);

  return usePageReady(ready, `${kind}-${details.id}`);
}
