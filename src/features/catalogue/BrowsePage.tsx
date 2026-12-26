import { useSearchParams } from 'react-router-dom';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';
import { ANIMATION_GENRE, animeParams, useTmdbPaged } from '@/lib/tmdb/hooks';
import type { MediaKind } from '@/lib/tmdb/types';
import { FilterBar } from './FilterBar';
import { discoverParams, readFilters } from './filters';
import { MediaGrid } from './MediaGrid';

type Props = { section: 'movies' | 'series' | 'anime' };

const TITLES: Record<Props['section'], MessageKey> = {
  movies: 'nav.movies',
  series: 'nav.series',
  anime: 'nav.anime',
};

export function BrowsePage({ section }: Props) {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params);

  // Anime has both series and films; the others are fixed.
  const kind: MediaKind =
    section === 'movies'
      ? 'movie'
      : section === 'series'
        ? 'tv'
        : params.get('type') === 'movie'
          ? 'movie'
          : 'tv';

  const switchType = (k: MediaKind) => {
    const next = new URLSearchParams(params);
    if (k === 'movie') next.set('type', 'movie');
    else next.delete('type');
    next.delete('genre'); // movie and TV genre ids differ
    setParams(next, { replace: true });
  };

  const base = discoverParams(kind, filters);
  const query = section === 'anime' ? { ...base, ...animeParams(filters.genre) } : base;
  const list = useTmdbPaged(`discover/${kind}`, query, section !== 'anime');

  return (
    <div className="phone:gap-4 pc:flex-row pc:flex-wrap pc:items-center pc:justify-between pc:gap-y-8 flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="app:text-5xl app:font-semibold app:tracking-[-0.03em] text-3xl font-bold">
          {t(TITLES[section])}
        </h1>
        {section === 'anime' && (
          <div
            role="tablist"
            className="bg-surface app:rounded-full app:bg-white/[0.06] flex gap-1 rounded-lg p-1"
          >
            {(['tv', 'movie'] as const).map((k) => (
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
                {t(k === 'tv' ? 'nav.series' : 'nav.movies')}
              </button>
            ))}
          </div>
        )}
      </div>

      <FilterBar kind={kind} hideGenres={section === 'anime' ? [ANIMATION_GENRE] : []} />

      <div className="w-full">
        <MediaGrid
          items={list.data?.items}
          kind={kind}
          loading={list.isPending}
          error={list.isError}
          hasMore={Boolean(list.hasNextPage)}
          loadingMore={list.isFetchingNextPage}
          onLoadMore={() => list.fetchNextPage()}
          onRetry={() => list.refetch()}
          stale={list.isPlaceholderData}
        />
      </div>
    </div>
  );
}
