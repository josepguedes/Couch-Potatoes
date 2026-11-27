import { AddonCatalogRows } from '@/features/addons/AddonCatalogRows';
import { ContinueWatchingRow, WatchlistRow } from '@/features/library/HomeRows';
import { useI18n } from '@/i18n/i18n';
import { HOME_ROWS, useTmdb, type RowDef } from '@/lib/tmdb/hooks';
import type { MediaSummary, Paged } from '@/lib/tmdb/types';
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
    />
  );
}

export function HomePage() {
  const trending = useTmdb<Paged<MediaSummary>>('trending/all/week');
  const hero = trending.data?.results.find((m) => m.backdrop_path && m.media_type !== 'person');

  return (
    <div className="flex flex-col gap-10">
      <Hero item={hero} />
      <ContinueWatchingRow />
      <WatchlistRow />
      <AddonCatalogRows />
      {HOME_ROWS.map((row) => (
        <Row key={row.id} row={row} />
      ))}
    </div>
  );
}
