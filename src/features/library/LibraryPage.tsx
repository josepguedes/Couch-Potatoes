import { useQueries } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { PageLoader } from '@/components/ui/LogoLoader';
import { onPhone } from '@/lib/phone';
import { useImagesReady, usePageReady } from '@/lib/preload';
import { tmdbGet } from '@/lib/tmdb/client';
import { posterImage } from '@/lib/tmdb/images';
import type { MediaSummary } from '@/lib/tmdb/types';
import { useI18n } from '@/i18n/i18n';
import { ContinueWatchingRow, WatchlistCard } from './HomeRows';
import { useMyProgress, useToggleWatchlist, useWatchlist } from './hooks';

const GRID =
  'grid grid-cols-2 gap-x-3 gap-y-6 phone:max-sm:grid-cols-3 phone:max-sm:gap-x-2.5 phone:max-sm:gap-y-4 min-[480px]:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 min-[1800px]:grid-cols-8';

/** Everything that is yours: what you're in the middle of, and what you saved for later. */
export function LibraryPage() {
  const { t, lang } = useI18n();
  const later = useWatchlist();
  const progress = useMyProgress();
  const items = later.data ?? [];
  const toggle = useToggleWatchlist();
  // Saved titles arrive with their posters (the same queries the cards use).
  const first = useQueries({
    queries: items.slice(0, 14).map((w) => ({
      queryKey: ['tmdb', lang, `${w.media_type}/${w.tmdb_id}`, {}],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        tmdbGet<MediaSummary>(`${w.media_type}/${w.tmdb_id}`, lang, {}, signal),
      staleTime: 24 * 3600_000,
    })),
  });
  const imagesReady = useImagesReady(first.map((q) => (q.data ? posterImage(q.data) : null)));
  const ready = usePageReady(
    !later.isPending &&
      !progress.isPending &&
      (onPhone || !first.some((q) => q.isPending)) &&
      imagesReady,
    'library',
  );
  if (!ready) return <PageLoader />;

  return (
    <div className="phone:animate-none flex animate-[cp-appear_.4s_ease-out] flex-col gap-10">
      <h1 className="text-3xl font-bold">{t('nav.library')}</h1>

      {progress.data?.length ? <ContinueWatchingRow /> : null}

      <section id="later" className="flex scroll-mt-24 flex-col gap-4">
        <h2 className="flex items-baseline gap-2 text-lg font-semibold sm:text-xl">
          {t('home.myList')}
          {items.length > 0 && (
            <span className="text-muted text-sm font-medium tabular-nums">{items.length}</span>
          )}
        </h2>
        {items.length > 0 ? (
          <ul className={GRID}>
            {items.map((w) => (
              <li key={`${w.media_type}-${w.tmdb_id}`} className="group relative">
                <WatchlistCard item={w} />
                <button
                  type="button"
                  onClick={() =>
                    toggle.mutate({ tmdbId: w.tmdb_id, mediaType: w.media_type, add: false })
                  }
                  aria-label={t('library.remove')}
                  title={t('library.remove')}
                  className="phone:top-1 phone:right-1 absolute top-2 right-2 z-10 grid size-8 place-items-center rounded-full bg-black/70 text-sm text-white backdrop-blur transition-[opacity,background-color,transform] hover:scale-110 hover:bg-red-600 focus-visible:opacity-100 active:scale-95 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        ) : (
          !later.isPending && (
            <div className="border-border bg-surface/50 flex flex-col items-center gap-4 rounded-2xl border border-dashed px-6 py-14 text-center">
              <span aria-hidden className="text-4xl">
                🍿
              </span>
              <p className="text-muted max-w-sm">{t('library.emptyLater')}</p>
              <Link
                to="/movies"
                className="bg-accent text-bg hover:bg-accent-strong inline-flex min-h-11 items-center rounded-full px-5 font-semibold"
              >
                {t('library.browse')}
              </Link>
            </div>
          )
        )}
      </section>
    </div>
  );
}
