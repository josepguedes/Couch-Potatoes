import { useEffect, useMemo, useState } from 'react';
import { TMDB_REGION } from '@/i18n/i18n';
import { useTmdb } from '@/lib/tmdb/hooks';
import { isAnime, type MediaKind, type MediaSummary, type Paged } from '@/lib/tmdb/types';
import { rankTitles, readSnapshot, writeSnapshot } from './topTen';
import { useAvailableTitles } from './useAvailableTitles';
import { isoDay } from '@/features/upcoming/release';

const DAY = 6 * 60 * 60 * 1000;

/** Movies out in the last ~5 months; series with an episode in the last 3 weeks. */
function recentRange(kind: MediaKind): Record<string, string> {
  const to = new Date();
  const from = new Date(to);
  from.setDate(from.getDate() - (kind === 'movie' ? 150 : 21));
  return kind === 'movie'
    ? { 'primary_release_date.gte': isoDay(from), 'primary_release_date.lte': isoDay(to) }
    : { 'air_date.gte': isoDay(from), 'air_date.lte': isoDay(to) };
}

/**
 * Today's ten most watched and best liked titles of one kind that can be played right now:
 * nothing "coming soon", nothing without a source. Worked out once a day (the first visit),
 * then kept the same until the day changes.
 */
export function useTopTen(kind: MediaKind): { list: MediaSummary[]; working: boolean } {
  const day = isoDay();
  const snapshot = useMemo(() => readSnapshot(kind, day), [kind, day]);

  // Only asked when today's list isn't saved yet.
  const need = (path: string) => (snapshot ? null : path);
  const today = useTmdb<Paged<MediaSummary>>(need(`trending/${kind}/day`), {}, DAY);
  const week = useTmdb<Paged<MediaSummary>>(need(`trending/${kind}/week`), {}, DAY);
  // What came out lately (movies) or is on air now (series), liked and talked about. Only
  // these can be in the list, so it is about what is new, not all-time favourites.
  const [range] = useState(() => recentRange(kind));
  const discoverParams = {
    ...range,
    'vote_average.gte': 6.5,
    'vote_count.gte': 60,
    sort_by: 'popularity.desc',
    ...(kind === 'movie' ? { region: TMDB_REGION } : {}),
  };
  const recent = useTmdb<Paged<MediaSummary>>(need(`discover/${kind}`), discoverParams, DAY);
  const recent2 = useTmdb<Paged<MediaSummary>>(
    need(`discover/${kind}`),
    { ...discoverParams, page: 2 },
    DAY,
  );
  const loaded = [today, week, recent, recent2];
  const ranked = useMemo(
    () =>
      loaded.every((q) => q.data || q.isError)
        ? rankTitles(
            [today, week, recent].map((q) => (q.data?.results ?? []).filter((m) => !isAnime(m))),
            new Date(),
            new Set(
              [...(recent.data?.results ?? []), ...(recent2.data?.results ?? [])].map((m) => m.id),
            ),
          )
        : undefined,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- by the data, not the query objects
    [today.data, week.data, recent.data, recent2.data, today.isError, week.isError, recent.isError],
  );

  const { available, checking } = useAvailableTitles(snapshot ? undefined : ranked, 10, kind);

  const finished = !snapshot && ranked !== undefined && !checking;
  useEffect(() => {
    if (finished && available.length >= 3) writeSnapshot(kind, available, day);
  }, [finished, available, kind, day]);

  return {
    list: (snapshot ?? available).slice(0, 10),
    working: !snapshot && (ranked === undefined || checking),
  };
}
