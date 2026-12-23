import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { PageLoader } from '@/components/ui/LogoLoader';
import { useImagesReady } from '@/lib/preload';
import { posterImage } from '@/lib/tmdb/images';
import { useI18n } from '@/i18n/i18n';
import type { MediaKind, MediaSummary } from '@/lib/tmdb/types';
import { PosterCard } from './PosterCard';

type Props = {
  items: MediaSummary[] | undefined;
  kind: MediaKind;
  loading: boolean;
  error: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  onRetry: () => void;
  empty?: string;
  /** Showing the previous results while new filters load. */
  stale?: boolean;
  dateBadge?: boolean;
};

const GRID =
  'grid grid-cols-2 gap-x-3 gap-y-6 phone:max-sm:grid-cols-3 phone:max-sm:gap-x-2.5 phone:max-sm:gap-y-4 min-[480px]:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 min-[1800px]:grid-cols-8';

export function MediaGrid(props: Props) {
  const { t } = useI18n();
  const {
    items,
    kind,
    loading,
    error,
    hasMore,
    loadingMore,
    onLoadMore,
    onRetry,
    empty,
    stale,
    dateBadge,
  } = props;
  // The first screenful of posters is loaded before the grid shows.
  const postersReady = useImagesReady((items ?? []).slice(0, 14).map(posterImage));

  if (error && !items?.length) {
    return (
      <div className="flex flex-col items-start gap-3">
        <Alert tone="error">{t('error.generic')}</Alert>
        <Button variant="secondary" onClick={onRetry}>
          {t('common.retry')}
        </Button>
      </div>
    );
  }

  if ((loading && !items?.length) || (items?.length && !postersReady)) return <PageLoader />;

  if (!items?.length) {
    return (
      <p className="border-border text-muted rounded-xl border border-dashed p-10 text-center">
        {empty ?? t('catalogue.empty')}
      </p>
    );
  }

  return (
    <div className="flex flex-col items-center gap-8">
      <ul
        className={`${GRID} w-full transition-opacity ${stale ? 'pointer-events-none opacity-40' : ''}`}
        aria-busy={stale || undefined}
      >
        {items.map((item, i) => (
          <li key={`${item.media_type ?? kind}-${item.id}`}>
            <PosterCard item={item} kind={kind} eager={i < 12} dateBadge={dateBadge} />
          </li>
        ))}
      </ul>
      {hasMore && (
        <Button variant="secondary" onClick={onLoadMore} loading={loadingMore}>
          {t('catalogue.loadMore')}
        </Button>
      )}
    </div>
  );
}
