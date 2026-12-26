import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useI18n } from '@/i18n/i18n';
import { useTmdbPaged } from '@/lib/tmdb/hooks';
import type { MediaKind } from '@/lib/tmdb/types';
import { FilterBar } from './FilterBar';
import { matchesFilters, readFilters } from './filters';
import { MediaGrid } from './MediaGrid';

type Scope = 'multi' | MediaKind;

export function SearchPage() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const q = (params.get('q') ?? '').trim();
  const scope: Scope =
    params.get('type') === 'movie' ? 'movie' : params.get('type') === 'tv' ? 'tv' : 'multi';
  const filters = readFilters(params);
  const [text, setText] = useState(q);

  // Debounce typing into the URL (one request per pause, and history stays clean).
  useEffect(() => {
    const id = setTimeout(() => {
      if (text.trim() === q) return;
      const next = new URLSearchParams(params);
      if (text.trim()) next.set('q', text.trim());
      else next.delete('q');
      setParams(next, { replace: true });
    }, 350);
    return () => clearTimeout(id);
  }, [text, q, params, setParams]);

  const setScope = (s: Scope) => {
    const next = new URLSearchParams(params);
    if (s === 'multi') next.delete('type');
    else next.set('type', s);
    next.delete('genre');
    setParams(next, { replace: true });
  };

  const yearParam =
    scope === 'movie'
      ? { primary_release_year: filters.year }
      : scope === 'tv'
        ? { first_air_date_year: filters.year }
        : {};
  const searching = q.length >= 2;
  const trendingPath = `trending/${scope === 'multi' ? 'all' : scope}/week`;
  const list = useTmdbPaged(
    searching ? `search/${scope}` : trendingPath,
    searching ? { query: q, ...yearParam } : {},
  );
  const items = list.data?.items.filter((m) => matchesFilters(m, filters));

  return (
    <div className="phone:gap-5 flex flex-col gap-6">
      <h1 className="phone:sr-only app:text-5xl app:font-semibold app:tracking-[-0.03em] text-3xl font-bold">
        {t('nav.search')}
      </h1>

      <div className="flex flex-col gap-4">
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t('search.placeholder')}
          aria-label={t('nav.search')}
          maxLength={100}
          autoFocus
          className="border-border bg-surface text-text placeholder:text-muted/70 focus:border-accent phone:min-h-12 phone:rounded-full phone:px-5 app:rounded-2xl app:border-transparent app:bg-text/[0.07] app:focus:bg-text/10 app:min-h-16 app:px-6 app:text-xl min-h-14 w-full rounded-xl border px-4 text-lg focus:outline-none"
        />
        <div className="flex flex-wrap items-end gap-4">
          <div
            role="tablist"
            className="bg-surface app:rounded-full app:bg-white/[0.06] flex gap-1 rounded-lg p-1"
          >
            {(['multi', 'movie', 'tv'] as const).map((s) => (
              <button
                key={s}
                role="tab"
                aria-selected={scope === s}
                onClick={() => setScope(s)}
                className={`app:rounded-full app:px-5 app:font-semibold app:transition-colors min-h-10 rounded-md px-4 text-sm font-medium ${
                  scope === s
                    ? 'bg-surface-2 text-text app:bg-text app:text-bg'
                    : 'text-muted hover:text-text'
                }`}
              >
                {t(s === 'multi' ? 'filters.all' : s === 'movie' ? 'nav.movies' : 'nav.series')}
              </button>
            ))}
          </div>
          <FilterBar kind={scope === 'tv' ? 'tv' : 'movie'} showSort={false} />
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {!searching && <h2 className="text-xl font-semibold">{t('search.trending')}</h2>}
        <MediaGrid
          items={items}
          kind={scope === 'tv' ? 'tv' : 'movie'}
          loading={list.isPending}
          error={list.isError}
          hasMore={Boolean(list.hasNextPage)}
          loadingMore={list.isFetchingNextPage}
          onLoadMore={() => list.fetchNextPage()}
          onRetry={() => list.refetch()}
          stale={list.isPlaceholderData}
          empty={searching ? t('search.noResults', { q }) : t('error.generic')}
        />
      </div>
    </div>
  );
}
