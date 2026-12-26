import { useMemo } from 'react';
import { PageLoader } from '@/components/ui/LogoLoader';
import { isoDay } from '@/features/upcoming/release';
import { TMDB_REGION } from '@/i18n/i18n';
import { useNow } from '@/lib/clock';
import { usePageReady } from '@/lib/preload';
import { LIVE_MS, useTmdb } from '@/lib/tmdb/hooks';
import { type MediaSummary, type Paged } from '@/lib/tmdb/types';
import { PcHome } from './PcHome';

export function HomePage() {
  const trending = useTmdb<Paged<MediaSummary>>('trending/all/week', {}, undefined, LIVE_MS);
  // The carousel: movies from the last few months that people rate well, most popular first.
  // The window moves with the calendar, so a page left open overnight picks up new releases.
  const day = isoDay(new Date(useNow(10 * 60_000)));
  const range = useMemo(() => {
    const from = new Date(`${day}T12:00:00`);
    from.setDate(from.getDate() - 150);
    return { from: isoDay(from), to: day };
  }, [day]);
  const recent = useTmdb<Paged<MediaSummary>>(
    'discover/movie',
    {
      'primary_release_date.gte': range.from,
      'primary_release_date.lte': range.to,
      'vote_average.gte': 7,
      'vote_count.gte': 250,
      region: TMDB_REGION,
      sort_by: 'popularity.desc',
    },
    undefined,
    LIVE_MS,
  );
  // The carousel is movies only, newest first.
  const withBackdrop = (list: MediaSummary[] | undefined) =>
    (list ?? []).filter(
      (m) => m.backdrop_path && (m.media_type ?? 'movie') === 'movie' && m.release_date,
    );
  const newestFirst = (a: MediaSummary, b: MediaSummary) =>
    (b.release_date ?? '').localeCompare(a.release_date ?? '');
  const recentHeroes = withBackdrop(recent.data?.results).sort(newestFirst).slice(0, 6);
  // Few recent hits (or the list failed): fill up with trending movies.
  const heroes =
    recentHeroes.length >= 3
      ? recentHeroes
      : [...recentHeroes, ...withBackdrop(trending.data?.results)].slice(0, 6);
  // Potato only until the lists are in; pictures fade in by themselves.
  const settled = (q: { isError: boolean; data: unknown }) => q.isError || Boolean(q.data);
  const ready = usePageReady(settled(trending) && settled(recent), 'home', 5000);

  return ready ? <PcHome heroes={heroes} /> : <PageLoader />;
}
