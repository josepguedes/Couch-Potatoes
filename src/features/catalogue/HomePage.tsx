import { useState } from 'react';
import { PageLoader } from '@/components/ui/LogoLoader';
import { AddonCatalogRows } from '@/features/addons/AddonCatalogRows';
import { ContinueWatchingRow, WatchlistRow } from '@/features/library/HomeRows';
import { isoDay } from '@/features/upcoming/release';
import { TMDB_REGION, useI18n } from '@/i18n/i18n';
import { useImagesReady } from '@/lib/preload';
import { HOME_ROWS, useTmdb, type RowDef } from '@/lib/tmdb/hooks';
import { heroImage, posterImage } from '@/lib/tmdb/images';
import type { MediaSummary, Paged } from '@/lib/tmdb/types';
import { GenreChips } from './GenreChips';
import { Hero } from './Hero';
import { MediaRow } from './MediaRow';

function Row({ row }: { row: RowDef }) {
  const { t } = useI18n();
  const { data, isPending, isError } = useTmdb<Paged<MediaSummary>>(row.path, row.params);
  return (
    <MediaRow
      title={t(row.titleKey)}
      items={data?.results.filter((m) => m.media_type !== 'person')}
      kind={row.kind}
      loading={isPending}
      error={isError}
      dateBadge={row.dateBadge}
    />
  );
}

export function HomePage() {
  const trending = useTmdb<Paged<MediaSummary>>('trending/all/week');
  // The carousel: movies from the last few months that people rate well, most popular first.
  const [range] = useState(() => {
    const now = new Date();
    const from = new Date(now);
    from.setDate(from.getDate() - 150);
    return { from: isoDay(from), to: isoDay(now) };
  });
  const recent = useTmdb<Paged<MediaSummary>>('discover/movie', {
    'primary_release_date.gte': range.from,
    'primary_release_date.lte': range.to,
    'vote_average.gte': 7,
    'vote_count.gte': 250,
    region: TMDB_REGION,
    sort_by: 'popularity.desc',
  });
  const withBackdrop = (list: MediaSummary[] | undefined) =>
    (list ?? []).filter((m) => m.backdrop_path && m.media_type !== 'person');
  const recentHeroes = withBackdrop(recent.data?.results).slice(0, 6);
  // Few recent hits (or the list failed): fill up with what is trending.
  const heroes =
    recentHeroes.length >= 3
      ? recentHeroes
      : [...recentHeroes, ...withBackdrop(trending.data?.results)].slice(0, 6);
  const hero = heroes[0];

  // Potato until the top of the page is ready: the hero picture and the first row's
  // posters (the same trending list). The rest renders underneath meanwhile, so its
  // data and images are on their way too.
  const items = trending.data?.results.filter((m) => m.media_type !== 'person') ?? [];
  const imagesReady = useImagesReady([heroImage(hero), ...items.slice(0, 8).map(posterImage)]);
  const settled = (q: { isError: boolean; data: unknown }) => q.isError || Boolean(q.data);
  const ready = settled(trending) && settled(recent) && imagesReady;

  return (
    <>
      {!ready && <PageLoader />}
      <div
        className={`flex flex-col gap-10 ${ready ? 'animate-[cp-appear_.4s_ease-out]' : 'hidden'}`}
      >
        <Hero items={heroes} />
        <GenreChips />
        <ContinueWatchingRow />
        <WatchlistRow />
        <AddonCatalogRows />
        {HOME_ROWS.map((row) => (
          <Row key={row.id} row={row} />
        ))}
      </div>
    </>
  );
}
