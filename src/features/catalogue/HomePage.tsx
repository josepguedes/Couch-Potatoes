import { useMemo } from 'react';
import { PageLoader } from '@/components/ui/LogoLoader';
import { LazyMount } from '@/components/LazyMount';
import { AddonCatalogRows } from '@/features/addons/AddonCatalogRows';
import { useEnabledAddons } from '@/features/addons/hooks';
import { listableCatalogs } from '@/features/addons/stremio';
import { ContinueWatchingRow, WatchlistRow } from '@/features/library/HomeRows';
import { isoDay } from '@/features/upcoming/release';
import { TMDB_REGION, useI18n } from '@/i18n/i18n';
import { useNow } from '@/lib/clock';
import { useImagesReady, usePageReady } from '@/lib/preload';
import { HOME_ROWS, LIVE_MS, useMovie, useTmdb, type RowDef } from '@/lib/tmdb/hooks';
import { heroImage, posterImage } from '@/lib/tmdb/images';
import { isAnime, type MediaSummary, type Paged } from '@/lib/tmdb/types';
import { ChristmasBanner } from '@/features/christmas/ChristmasBanner';
import { Hero } from './Hero';
import { HomeSection } from './HomeSection';
import { MediaRow } from './MediaRow';
import { TopTenRow } from './TopTenRow';

/** Where a row's own "See all" goes, when that differs from its section's. */
const ROW_LINK: Record<string, string> = {
  upcoming: '/coming-soon',
  anime: '/anime',
  animeNew: '/anime',
  animeFilms: '/anime?type=movie',
};

function Row({ row }: { row: RowDef }) {
  const { t } = useI18n();
  const { data, isPending, isError } = useTmdb<Paged<MediaSummary>>(
    row.path,
    row.params,
    undefined,
    LIVE_MS,
  );
  return (
    <MediaRow
      title={t(row.titleKey)}
      items={data?.results.filter(
        (m) => m.media_type !== 'person' && (row.id.startsWith('anime') || !isAnime(m)),
      )}
      kind={row.kind}
      loading={isPending}
      error={isError}
      dateBadge={row.dateBadge}
      href={ROW_LINK[row.id]}
      headingLevel={3}
    />
  );
}

const rowsOf = (ids: string[]) => ids.flatMap((id) => HOME_ROWS.filter((r) => r.id === id));
const MOVIE_ROWS = rowsOf(['now', 'upcoming', 'top']);
const SERIES_ROWS = rowsOf(['series', 'onair']);
const ANIME_ROWS = rowsOf(['anime', 'animeNew', 'animeFilms']);

export function HomePage() {
  const { t } = useI18n();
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
  const hero = heroes[0];
  const { data: addons } = useEnabledAddons();
  const hasAddonRows = (addons ?? []).some((a) => listableCatalogs(a).length > 0);

  // Potato until the top of the page is ready: the hero picture and the first row's
  // posters (the same trending list). The rest renders underneath meanwhile, so its
  // data and images are on their way too.
  const items = trending.data?.results.filter((m) => m.media_type !== 'person') ?? [];
  const imagesReady = useImagesReady([heroImage(hero), ...items.slice(0, 8).map(posterImage)]);
  const settled = (q: { isError: boolean; data: unknown }) => q.isError || Boolean(q.data);
  const heroDetails = useMovie(hero?.id ?? null);
  const ready = usePageReady(
    settled(trending) && settled(recent) && imagesReady && (!hero || settled(heroDetails)),
    'home',
    10_000,
  );

  return (
    <>
      {!ready && <PageLoader />}
      <div
        className={`flex flex-col gap-12 ${ready ? 'animate-[cp-appear_.4s_ease-out]' : 'hidden'}`}
      >
        <Hero items={heroes} />
        <ChristmasBanner />

        {/* Yours: where you left off, and what you saved. */}
        <div className="flex flex-col gap-10">
          <ContinueWatchingRow />
          <WatchlistRow />
        </div>

        <TopTenRow kind="movie" />
        <TopTenRow kind="tv" />

        <HomeSection
          title={t('nav.movies')}
          hint={t('home.section.moviesHint')}
          href="/movies"
          icon="movies"
          seeAll={t('home.seeAll')}
        >
          {MOVIE_ROWS.map((row) => (
            <LazyMount key={row.id}>
              <Row row={row} />
            </LazyMount>
          ))}
        </HomeSection>

        <HomeSection
          title={t('home.section.series')}
          hint={t('home.section.seriesHint')}
          href="/series"
          icon="series"
          seeAll={t('home.seeAll')}
        >
          {SERIES_ROWS.map((row) => (
            <LazyMount key={row.id}>
              <Row row={row} />
            </LazyMount>
          ))}
        </HomeSection>

        <HomeSection
          title={t('nav.anime')}
          hint={t('home.section.animeHint')}
          href="/anime"
          icon="anime"
          seeAll={t('home.seeAll')}
        >
          {ANIME_ROWS.map((row) => (
            <LazyMount key={row.id}>
              <Row row={row} />
            </LazyMount>
          ))}
        </HomeSection>

        {hasAddonRows && (
          <HomeSection title={t('home.section.addons')} hint={t('home.section.addonsHint')}>
            <LazyMount minHeight="22rem">
              <div className="flex flex-col gap-10">
                <AddonCatalogRows headingLevel={3} />
              </div>
            </LazyMount>
          </HomeSection>
        )}
      </div>
    </>
  );
}
