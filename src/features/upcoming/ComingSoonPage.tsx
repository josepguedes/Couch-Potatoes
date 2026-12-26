import { useSearchParams } from 'react-router-dom';
import { MediaGrid } from '@/features/catalogue/MediaGrid';
import { useI18n } from '@/i18n/i18n';
import { upcomingParams, useTmdbPaged } from '@/lib/tmdb/hooks';
import type { MediaKind } from '@/lib/tmdb/types';

/** Movies and series that aren't out yet, so there's no source to watch them. */
export function ComingSoonPage() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const kind: MediaKind = params.get('type') === 'tv' ? 'tv' : 'movie';
  const list = useTmdbPaged(`discover/${kind}`, upcomingParams(kind));
  // Unannounced placeholders (no poster) only clutter the grid.
  const items = list.data?.items.filter((m) => m.poster_path);

  const switchType = (k: MediaKind) => {
    const next = new URLSearchParams(params);
    if (k === 'tv') next.set('type', 'tv');
    else next.delete('type');
    setParams(next, { replace: true });
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="app:text-5xl app:font-semibold app:tracking-[-0.03em] text-3xl font-bold">
            {t('nav.comingSoon')}
          </h1>
          <p className="text-muted mt-1">{t('comingSoon.subtitle')}</p>
        </div>
        <div
          role="tablist"
          className="bg-surface app:rounded-full app:bg-white/[0.06] flex gap-1 rounded-lg p-1"
        >
          {(['movie', 'tv'] as const).map((k) => (
            <button
              key={k}
              role="tab"
              aria-selected={kind === k}
              onClick={() => switchType(k)}
              className={`app:rounded-full app:px-5 app:font-semibold app:transition-colors min-h-10 rounded-md px-4 text-sm font-medium ${
                kind === k
                  ? 'bg-surface-2 text-text app:bg-text app:text-bg'
                  : 'text-muted hover:text-text'
              }`}
            >
              {t(k === 'movie' ? 'nav.movies' : 'nav.series')}
            </button>
          ))}
        </div>
      </div>

      <MediaGrid
        items={items}
        kind={kind}
        loading={list.isPending}
        error={list.isError}
        hasMore={Boolean(list.hasNextPage)}
        loadingMore={list.isFetchingNextPage}
        onLoadMore={() => void list.fetchNextPage()}
        onRetry={() => void list.refetch()}
        empty={t('comingSoon.empty')}
        stale={list.isPlaceholderData}
        dateBadge
      />
    </div>
  );
}
