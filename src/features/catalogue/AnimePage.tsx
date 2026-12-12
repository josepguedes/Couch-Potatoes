import { useMemo, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { LazyMount } from '@/components/LazyMount';
import { PageLoader } from '@/components/ui/LogoLoader';
import { isoDay } from '@/features/upcoming/release';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/en';
import { useImagesReady, usePageReady } from '@/lib/preload';
import { useNow } from '@/lib/clock';
import { animeParams, LIVE_MS, useGenres, useTmdb, useTv } from '@/lib/tmdb/hooks';
import { heroImage } from '@/lib/tmdb/images';
import type { Params } from '@/lib/tmdb/client';
import { type MediaKind, type MediaSummary, type Paged } from '@/lib/tmdb/types';
import { HomeSection } from './HomeSection';
import { AnimeHero } from './AnimeHero';
import { BrowsePage } from './BrowsePage';
import { MediaRow, ScrollRow } from './MediaRow';
import { PosterCard } from './PosterCard';

/** The anime page has its own colours: everything that uses the accent turns pink. */
const THEME = {
  '--color-accent': '#ff5c9a',
  '--color-accent-strong': '#ff86b5',
} as CSSProperties;

/** The carousel moves on to the next set of anime this often. */
const ROTATE_MS = 3 * 60 * 60 * 1000;

type Query = { path: string; params: Params };

const discover = (kind: MediaKind, extra: Params): Query => ({
  path: `discover/${kind}`,
  params: { ...animeParams(), ...extra },
});

function useList(q: Query, refreshMs?: number) {
  return useTmdb<Paged<MediaSummary>>(q.path, q.params, undefined, refreshMs);
}

function AnimeRow({
  title,
  kind,
  query,
  href,
}: {
  title: string;
  kind: MediaKind;
  query: Query;
  href?: string;
}) {
  const { data, isPending, isError } = useList(query);
  return (
    <MediaRow
      title={title}
      items={data?.results}
      kind={kind}
      loading={isPending}
      error={isError}
      href={href}
    />
  );
}

/** /anime: the landing page; filters, genre or "Browse all" open the full grid. */
export function AnimePage() {
  const [params] = useSearchParams();
  const browsing = ['browse', 'genre', 'year', 'rating', 'sort', 'type'].some((k) => params.has(k));
  return (
    <div style={THEME} className="contents">
      {browsing ? <BrowsePage section="anime" /> : <AnimeLanding />}
    </div>
  );
}

// ── Season ────────────────────────────────────────────────────────────────────
const SEASONS = [
  { key: 'anime.season.winter', from: '01-01', to: '03-31' },
  { key: 'anime.season.spring', from: '04-01', to: '06-30' },
  { key: 'anime.season.summer', from: '07-01', to: '09-30' },
  { key: 'anime.season.fall', from: '10-01', to: '12-31' },
] as const satisfies readonly { key: MessageKey; from: string; to: string }[];

function currentSeason(now = new Date()) {
  const season = SEASONS[Math.floor(now.getMonth() / 3)]!;
  const y = now.getFullYear();
  return { ...season, year: y, from: `${y}-${season.from}`, to: `${y}-${season.to}` };
}

// ── Genres ────────────────────────────────────────────────────────────────────
const GENRE_TILES: { id: number; gradient: string }[] = [
  { id: 10759, gradient: 'from-rose-600 to-orange-500' },
  { id: 35, gradient: 'from-amber-500 to-yellow-400' },
  { id: 18, gradient: 'from-indigo-600 to-blue-500' },
  { id: 10765, gradient: 'from-fuchsia-600 to-violet-600' },
  { id: 9648, gradient: 'from-slate-600 to-zinc-500' },
  { id: 10751, gradient: 'from-emerald-500 to-teal-500' },
  { id: 80, gradient: 'from-red-700 to-neutral-700' },
  { id: 10762, gradient: 'from-sky-500 to-cyan-400' },
];

function GenreTiles() {
  const { t } = useI18n();
  const { genres } = useGenres('tv');
  if (genres.length === 0) return null;
  return (
    <section aria-label={t('home.byGenre')} className="flex flex-col gap-4">
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {GENRE_TILES.flatMap(({ id, gradient }) => {
          const g = genres.find((x) => x.id === id);
          return g
            ? [
                <li key={id}>
                  <Link
                    to={`/anime?genre=${id}`}
                    className={`flex h-24 items-end rounded-2xl bg-gradient-to-br p-4 text-lg font-extrabold text-white shadow-lg transition-transform hover:-translate-y-1 ${gradient}`}
                  >
                    {g.name}
                  </Link>
                </li>,
              ]
            : [];
        })}
      </ul>
    </section>
  );
}

// ── Top 10 ────────────────────────────────────────────────────────────────────
function Top10({ items }: { items: MediaSummary[] }) {
  const { t } = useI18n();
  if (items.length < 3) return null;
  return (
    <ScrollRow title={t('anime.top10')} subtitle={t('anime.top10Hint')}>
      {items.slice(0, 10).map((item, i) => (
        <li
          key={item.id}
          className="relative flex w-52 shrink-0 snap-start items-end sm:w-60 lg:w-64"
        >
          <span aria-hidden className="cp-rank absolute bottom-10 left-0 select-none">
            {i + 1}
          </span>
          <div className="relative z-10 ml-auto w-32 sm:w-36 lg:w-40">
            <PosterCard item={item} kind="tv" eager={i < 4} />
          </div>
        </li>
      ))}
    </ScrollRow>
  );
}

/** `days` ago, as TMDB's date filters want it. */
function recentDay(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return isoDay(d);
}

function AnimeLanding() {
  const { t } = useI18n();
  const season = useMemo(() => currentSeason(), []);

  const popular = useList(discover('tv', { sort_by: 'popularity.desc', 'vote_count.gte': 100 }));
  // The carousel is new anime (started within the last months) with an episode out lately:
  // long runners like Naruto or One Piece keep airing but are not new.
  const newAnime = (months: number, withinDays: number) =>
    discover('tv', {
      'first_air_date.gte': recentDay(months * 30),
      'air_date.gte': recentDay(withinDays),
      'air_date.lte': isoDay(),
      sort_by: 'popularity.desc',
      'vote_count.gte': 20,
    });
  const fresh = useList(newAnime(9, 14), LIVE_MS);
  // Too few: look further back (a season that started a year ago may still be airing).
  const withBackdrop = (r?: Paged<MediaSummary>) =>
    (r?.results ?? []).filter((m) => m.backdrop_path);
  const needMore = Boolean(fresh.data) && withBackdrop(fresh.data).length < 3;
  const wider = useTmdb<Paged<MediaSummary>>(
    needMore ? 'discover/tv' : null,
    newAnime(18, 21).params,
    undefined,
    LIVE_MS,
  );
  const airing = needMore ? wider : fresh;
  // More candidates than slides: the set shifts every few hours, so the carousel is not the
  // same all day, and the list itself is looked at again every half hour.
  const pool = withBackdrop(airing.data).slice(0, 12);
  const block = Math.floor(useNow(10 * 60_000) / ROTATE_MS);
  const shift = pool.length ? block % pool.length : 0;
  const heroes = [...pool.slice(shift), ...pool.slice(0, shift)]
    .slice(0, 6)
    .map((m) => ({ ...m, media_type: 'tv' as const }));
  const imagesReady = useImagesReady([heroImage(heroes[0])]);
  // The first slide shows its episodes and Watch button, which come with its details.
  const first = useTv(heroes[0]?.id ?? null, LIVE_MS);
  const ready = usePageReady(
    (airing.isError || Boolean(airing.data)) &&
      imagesReady &&
      (!heroes[0] || first.isError || Boolean(first.data)),
    'anime',
    10_000,
  );

  return (
    <>
      {!ready && <PageLoader />}
      <div
        className={`flex flex-col gap-12 ${ready ? 'animate-[cp-appear_.4s_ease-out]' : 'hidden'}`}
      >
        <AnimeHero items={heroes} />

        <div className="-mt-6 flex flex-wrap items-center gap-3">
          <Link
            to="/anime?browse=1"
            className="bg-accent text-bg hover:bg-accent-strong rounded-full px-5 py-2.5 text-sm font-bold"
          >
            {t('anime.browseAll')} →
          </Link>
          <Link
            to="/anime?type=movie"
            className="border-border hover:border-accent hover:text-accent rounded-full border px-5 py-2.5 text-sm font-semibold transition-colors"
          >
            {t('anime.films')}
          </Link>
        </div>

        <Top10 items={popular.data?.results ?? []} />

        <HomeSection title={t('anime.discover')} hint={t('anime.discoverHint')}>
          <LazyMount minHeight="12rem">
            <GenreTiles />
          </LazyMount>
          <LazyMount>
            <AnimeRow
              title={`${t('anime.thisSeason')} · ${t(season.key)} ${season.year}`}
              kind="tv"
              query={discover('tv', {
                'first_air_date.gte': season.from,
                'first_air_date.lte': season.to,
                sort_by: 'popularity.desc',
              })}
              href={`/anime?year=${season.year}`}
            />
          </LazyMount>
        </HomeSection>

        <HomeSection
          title={t('anime.bestOf')}
          hint={t('anime.bestOfHint')}
          href="/anime?sort=rating"
          seeAll={t('home.seeAll')}
        >
          <LazyMount>
            <AnimeRow
              title={t('anime.topRated')}
              kind="tv"
              query={discover('tv', { sort_by: 'vote_average.desc', 'vote_count.gte': 500 })}
              href="/anime?sort=rating"
            />
          </LazyMount>
        </HomeSection>

        <HomeSection
          title={t('anime.films')}
          hint={t('anime.filmsHint')}
          href="/anime?type=movie"
          seeAll={t('home.seeAll')}
        >
          <LazyMount>
            <AnimeRow
              title={t('anime.popularFilms')}
              kind="movie"
              query={discover('movie', { sort_by: 'popularity.desc', 'vote_count.gte': 100 })}
            />
          </LazyMount>
          <LazyMount>
            <AnimeRow
              title={t('anime.topFilms')}
              kind="movie"
              query={discover('movie', { sort_by: 'vote_average.desc', 'vote_count.gte': 400 })}
              href="/anime?type=movie&sort=rating"
            />
          </LazyMount>
        </HomeSection>
      </div>
    </>
  );
}
