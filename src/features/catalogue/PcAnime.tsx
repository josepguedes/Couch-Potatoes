import { Link } from 'react-router-dom';
import { LazyMount } from '@/components/LazyMount';
import { useI18n } from '@/i18n/i18n';
import { ANIMATION_GENRE, useGenres, useTmdb } from '@/lib/tmdb/hooks';
import type { MediaKind, MediaSummary, Paged } from '@/lib/tmdb/types';
import { discover, type Query } from './animeLists';
import { MediaRow } from './MediaRow';
import { PcSpotlight } from './PcSpotlight';

const CHIP =
  'inline-flex h-10 shrink-0 items-center rounded-full px-4.5 text-sm font-semibold transition-colors duration-200';

function Row({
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
  const { data, isPending, isError } = useTmdb<Paged<MediaSummary>>(query.path, query.params);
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

/** Anime on a computer: the genres in one line, then four rows. */
export function PcAnime({
  heroes,
  season,
}: {
  heroes: MediaSummary[];
  season: { from: string; to: string; year: number };
}) {
  const { t } = useI18n();
  const { genres } = useGenres('tv');
  return (
    <div className="flex flex-col gap-14">
      <PcSpotlight items={heroes} kind="tv" />
      <nav
        aria-label={t('home.byGenre')}
        className="phone:max-md:-mx-4 phone:max-md:flex-nowrap phone:max-md:overflow-x-auto phone:max-md:px-4 phone:max-md:[scrollbar-width:none] flex flex-wrap gap-2"
      >
        <Link to="/anime?browse=1" className={`${CHIP} bg-text text-bg hover:bg-white`}>
          {t('anime.browseAll')}
        </Link>
        {genres
          .filter((g) => g.id !== ANIMATION_GENRE)
          .slice(0, 9)
          .map((g) => (
            <Link
              key={g.id}
              to={`/anime?genre=${g.id}`}
              className={`${CHIP} bg-text/[0.08] text-text/80 hover:bg-text/15 hover:text-text`}
            >
              {g.name}
            </Link>
          ))}
      </nav>
      <Row
        title={t('home.popular')}
        kind="tv"
        query={discover('tv', { sort_by: 'popularity.desc', 'vote_count.gte': 100 })}
        href="/anime?browse=1"
      />
      <LazyMount>
        <Row
          title={t('anime.thisSeason')}
          kind="tv"
          query={discover('tv', {
            'first_air_date.gte': season.from,
            'first_air_date.lte': season.to,
            sort_by: 'popularity.desc',
          })}
          href={`/anime?year=${season.year}`}
        />
      </LazyMount>
      <LazyMount>
        <Row
          title={t('anime.topRated')}
          kind="tv"
          query={discover('tv', { sort_by: 'vote_average.desc', 'vote_count.gte': 500 })}
          href="/anime?sort=rating"
        />
      </LazyMount>
      <LazyMount>
        <Row
          title={t('anime.films')}
          kind="movie"
          query={discover('movie', { sort_by: 'popularity.desc', 'vote_count.gte': 100 })}
          href="/anime?type=movie"
        />
      </LazyMount>
    </div>
  );
}
