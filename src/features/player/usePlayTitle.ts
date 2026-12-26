import { useTitleProgress } from '@/features/library/hooks';
import { canResume, firstEpisode, type EpisodeRef } from '@/features/library/progress';
import { findImdbId } from '@/features/addons/cinemeta';
import { makeAlternatives } from '@/features/addons/videoIds';
import { stremioType, videoId, type StreamSubtitle } from '@/features/addons/stremio';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { useEnabledAddons } from '@/features/addons/hooks';
import { useI18n } from '@/i18n/i18n';
import { loadPrefs } from './prefs';
import { tmdbImage } from '@/lib/tmdb/images';
import { isUnreleased, movieNotOut } from '@/features/upcoming/release';
import {
  dateOf,
  titleOf,
  yearOf,
  type MediaKind,
  type MovieDetails,
  type TvDetails,
} from '@/lib/tmdb/types';
import { usePlayer } from './context';
import { getServerUrl } from '@/features/addons/streamingServer';
import {
  prefetchSubtitles,
  subtitlesQueryKey,
  useHasStreamAddons,
  useServerAvailable,
  useStreams,
} from './streams';
import { preloadSubtitleFiles, titleKeyOf, warmUp } from './warmup';

/** Everything the details page needs to start playback of a movie or series. */
export function usePlayTitle(
  details: MovieDetails | TvDetails,
  kind: MediaKind,
  { prefetch = true }: { prefetch?: boolean } = {},
) {
  const { play } = usePlayer();
  const tv = kind === 'tv' ? (details as TvDetails) : null;
  const movie = kind === 'movie' ? (details as MovieDetails) : null;
  const tmdbImdb = (movie ? movie.imdb_id : tv?.external_ids?.imdb_id) ?? null;
  // TMDB doesn't know the IMDb id of every title, and addons (like Stremio) go by IMDb ids:
  // without one the title would look unavailable, so look it up by name and year.
  const names = [titleOf(details), (details.original_title ?? details.original_name) || ''];
  const year = Number(yearOf(details)) || null;
  const lookup = useQuery({
    queryKey: ['imdb-lookup', kind, details.id],
    queryFn: ({ signal }) => findImdbId(names, kind, year, signal),
    enabled: !tmdbImdb,
    staleTime: Infinity,
    retry: 1,
  });
  const imdbId = tmdbImdb ?? lookup.data ?? null;
  const progress = useTitleProgress(details.id, kind);
  const canPlay = useHasStreamAddons(kind, imdbId);

  // Where "Play" goes: the saved episode, else the first one.
  const target: EpisodeRef | null = tv
    ? progress?.season != null && progress.episode != null
      ? { season: progress.season, episode: progress.episode }
      : firstEpisode(tv.seasons)
    : null;
  const resumeAt =
    progress && canResume(progress.position_seconds, progress.duration_seconds)
      ? progress.position_seconds
      : 0;

  // Warm the caches so pressing Play starts straight away.
  /** Not out yet: nothing is looked up or played, whatever the addons would list. */
  const releaseDate = dateOf(details);
  const unreleased = movie ? movieNotOut(releaseDate, movie.status) : isUnreleased(releaseDate);

  const { lang } = useI18n();
  // The other ids Stremio may know this video by, asked when the first finds nothing.
  const alternatives = useMemo(
    () =>
      imdbId
        ? makeAlternatives({ kind, imdbId, tmdbId: details.id, names, year }, target, lang)
        : undefined,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- by title and episode only
    [kind, imdbId, details.id, year, target?.season, target?.episode, lang],
  );
  const streamsQ = useStreams(
    kind,
    canPlay && prefetch && !unreleased ? imdbId : null,
    target,
    alternatives,
  );
  const serverQ = useServerAvailable();
  const runtimeMin = movie?.runtime ?? tv?.episode_run_time?.[0] ?? null;

  // Subtitles are listed while the page is open, so they are known by the time Play is pressed.
  const queryClient = useQueryClient();
  const { data: addons, isSuccess: addonsKnown } = useEnabledAddons();
  const subsKey = canPlay && prefetch && imdbId && addons ? imdbId : null;
  useEffect(() => {
    if (subsKey && addons)
      void prefetchSubtitles(queryClient, addons, kind, subsKey, target, alternatives).catch(
        () => undefined,
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- by title and episode only
  }, [subsKey, addons, kind, target?.season, target?.episode]);

  /** Hover / focus on Play: open the best server now so playback starts at once. */
  const warm = () => {
    if (imdbId && addons) {
      const type = stremioType(kind);
      const id = videoId(imdbId, target ?? undefined);
      const subs = queryClient.getQueryData<StreamSubtitle[]>(subtitlesQueryKey(type, id, addons));
      preloadSubtitleFiles(queryClient, subs, {
        uiLang: lang,
        preferredLang: loadPrefs(lang).subtitleLang,
        fileName: streamsQ.data?.[0]?.filename,
        serverUrl: serverQ.data === true ? getServerUrl() : null,
      });
    }
    warmUp({
      titleKey: titleKeyOf(kind, details.id),
      runtimeMin,
      originalLanguage: details.original_language,
      streams: streamsQ.data,
      serverUrl: getServerUrl(),
      serverAvailable: serverQ.data === true,
    });
  };

  const start = (ep: EpisodeRef | null, startAt = 0) => {
    if (!imdbId || unreleased) return;
    play({
      tmdbId: details.id,
      kind,
      imdbId,
      title: titleOf(details),
      backdrop: tmdbImage(details.backdrop_path, 'w1280') ?? null,
      runtimeMin,
      originalLanguage: details.original_language,
      names,
      year,
      releaseDate,
      status: details.status,
      seasons: tv?.seasons,
      season: ep?.season,
      episode: ep?.episode,
      startAt,
    });
  };

  /** Every addon answered and none has anything that plays (only known when prefetching). */
  const noSource =
    canPlay &&
    prefetch &&
    streamsQ.isSuccess &&
    !streamsQ.data.some((s) => s.kind === 'direct' || s.kind === 'torrent');
  /** No addon knows this title at all: it has no id to ask them by, or none covers it. */
  const unknown = !canPlay && addonsKnown && Boolean(imdbId || lookup.isSuccess);
  const unavailable = !unreleased && (noSource || unknown);

  return {
    canPlay,
    imdbId,
    progress,
    target,
    resumeAt,
    start,
    warm,
    releaseDate,
    unreleased,
    unavailable,
  };
}
