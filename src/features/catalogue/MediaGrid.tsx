import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { PageLoader } from '@/components/ui/LogoLoader';
import { onPhone } from '@/lib/phone';
import { useI18n } from '@/i18n/i18n';
import type { MediaKind, MediaSummary } from '@/lib/tmdb/types';
import { PosterCard, PosterSkeleton } from './PosterCard';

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
  'grid grid-cols-2 gap-x-3 gap-y-6 phone:max-sm:grid-cols-3 phone:max-sm:gap-x-2.5 phone:max-sm:gap-y-4 min-[480px]:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 min-[1800px]:grid-cols-8 pc:gap-x-5 pc:gap-y-9 pc:xl:grid-cols-6 pc:min-[1500px]:grid-cols-7 pc:min-[1800px]:grid-cols-8 app:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))]';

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

  if (loading && !items?.length) {
    if (onPhone) return <PageLoader />;
    return (
      <ul className={`${GRID} w-full`} aria-busy>
        {Array.from({ length: 18 }, (_, i) => (
          <li key={i}>
            <PosterSkeleton />
          </li>
        ))}
      </ul>
    );
  }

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
