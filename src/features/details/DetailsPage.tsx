import { Link, useParams } from 'react-router-dom';
import { Alert } from '@/components/ui/Alert';
import { LoadingImage } from '@/components/ui/LoadingImage';
import { PageLoader } from '@/components/ui/LogoLoader';
import { WatchlistButton } from '@/features/library/WatchlistButton';
import { PlayButton } from '@/features/player/PlayButton';
import { usePlayTitle } from '@/features/player/usePlayTitle';
import { MediaRow } from '@/features/catalogue/MediaRow';
import { Rating } from '@/features/catalogue/PosterCard';
import { TMDB_REGION, useI18n } from '@/i18n/i18n';
import { homePath } from '@/lib/desktop';
import { useMovie, useTv } from '@/lib/tmdb/hooks';
import { posterSrcSet, tmdbImage } from '@/lib/tmdb/images';
import { TmdbError } from '@/lib/tmdb/client';
import {
  titleOf,
  yearOf,
  type MediaKind,
  type MovieDetails,
  type TvDetails,
} from '@/lib/tmdb/types';
import { CastRow } from './CastRow';
import { Facts } from './Facts';
import { certification, formatRuntime, pickTrailer } from './pick';
import { Seasons } from './Seasons';
import { useDetailsReady } from './useDetailsReady';
import { TrailerButton } from './TrailerButton';

export function DetailsPage({ kind }: { kind: MediaKind }) {
  const { id } = useParams();
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) return <NotFoundTitle />;
  return kind === 'movie' ? <MovieLoader id={numericId} /> : <TvLoader id={numericId} />;
}

function MovieLoader({ id }: { id: number }) {
  const q = useMovie(id);
  return <Loaded query={q} kind="movie" />;
}

function TvLoader({ id }: { id: number }) {
  const q = useTv(id);
  return <Loaded query={q} kind="tv" />;
}

type Query = {
  data: MovieDetails | TvDetails | undefined;
  isPending: boolean;
  error: unknown;
};

function Loaded({ query, kind }: { query: Query; kind: MediaKind }) {
  const { t } = useI18n();
  if (query.isPending) {
    return <PageLoader />;
  }
  if (query.error instanceof TmdbError && query.error.status === 404) return <NotFoundTitle />;
  if (query.error || !query.data) return <Alert tone="error">{t('error.generic')}</Alert>;
  return <Details details={query.data} kind={kind} />;
}

function NotFoundTitle() {
  const { t } = useI18n();
  return (
    <div className="grid place-items-center gap-4 py-24 text-center">
      <h1 className="text-2xl font-bold">{t('details.notFound')}</h1>
      <Link to={homePath} className="text-accent hover:underline">
        {t('notFound.back')}
      </Link>
    </div>
  );
}

function Details({ details, kind }: { details: MovieDetails | TvDetails; kind: MediaKind }) {
  const { t, lang } = useI18n();
  const title = titleOf(details);
  const trailer = pickTrailer(details.videos?.results, lang);
  const cert = certification(details, TMDB_REGION);
  const tv = kind === 'tv' ? (details as TvDetails) : null;
  const movie = kind === 'movie' ? (details as MovieDetails) : null;
  const backdrop = details.backdrop_path ? tmdbImage(details.backdrop_path, 'w1280')! : null;
  const poster = details.poster_path
    ? {
        src: tmdbImage(details.poster_path, 'w500')!,
        srcSet: posterSrcSet(details.poster_path),
        sizes: '(min-width: 640px) 224px, 160px',
      }
    : null;
  // Potato until everything the page opens with is in, so it appears whole.
  const ready = useDetailsReady(details, kind, [backdrop, poster]);

  const facts = [
    yearOf(details),
    movie ? formatRuntime(movie.runtime) : null,
    tv ? t('details.seasonCount', { n: tv.number_of_seasons }) : null,
    cert,
  ].filter(Boolean);

  if (!ready) return <PageLoader />;

  return (
    <article className="flex animate-[cp-appear_.4s_ease-out] flex-col gap-10">
      <header className="relative -mx-4 -mt-6 overflow-hidden lg:-mx-8">
        {backdrop && (
          <LoadingImage
            src={backdrop}
            alt=""
            fetchPriority="high"
            className="absolute inset-0 size-full object-cover object-top opacity-40"
          />
        )}
        <div className="from-bg via-bg/70 to-bg/20 absolute inset-0 bg-gradient-to-t" />
        <div className="relative flex flex-col gap-6 px-4 pt-10 pb-8 sm:flex-row sm:items-end lg:px-8 lg:pt-20">
          <div className="bg-surface-2 relative w-40 shrink-0 self-center overflow-hidden rounded-xl shadow-2xl shadow-black/50 min-[1800px]:w-72 sm:w-56 sm:self-auto">
            {details.poster_path ? (
              <LoadingImage {...poster!} alt="" className="aspect-[2/3] w-full object-cover" />
            ) : (
              <div className="aspect-[2/3]" />
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            <p className="text-accent text-xs font-semibold tracking-widest uppercase">
              {t(kind === 'movie' ? 'catalogue.movie' : 'catalogue.series')}
            </p>
            <h1 className="text-3xl font-extrabold sm:text-5xl">{title}</h1>
            {details.tagline && <p className="text-muted italic">{details.tagline}</p>}
            <div className="text-muted flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <Rating value={details.vote_average} />
              {facts.map((f) => (
                <span key={f}>{f}</span>
              ))}
            </div>
            <ul className="flex flex-wrap gap-2">
              {details.genres.map((g) => (
                <li
                  key={g.id}
                  className="border-border text-muted rounded-full border px-3 py-1 text-xs"
                >
                  {g.name}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <PlayButton details={details} kind={kind} />
              {trailer && <TrailerButton video={trailer} title={title} />}
              <WatchlistButton tmdbId={details.id} mediaType={kind} />
            </div>
          </div>
        </div>
      </header>

      <div className="flex min-w-0 flex-col gap-8">
        <div className="grid items-start gap-8 lg:grid-cols-[1fr_27rem] lg:gap-10">
          <div className="flex min-w-0 flex-col gap-6">
            <section>
              <h2 className="mb-2 text-lg font-semibold sm:text-xl">{t('details.synopsis')}</h2>
              <p className="text-text/90 max-w-3xl leading-relaxed">
                {details.overview || t('details.noOverview')}
              </p>
            </section>
            <Facts details={details} kind={kind} />
          </div>
          <CastRow cast={movie?.credits?.cast ?? tv?.aggregate_credits?.cast} />
        </div>
        {tv && <TvSeasons tv={tv} />}
      </div>

      <MediaRow
        title={t('details.recommendations')}
        items={details.recommendations?.results}
        kind={kind}
      />
    </article>
  );
}

function TvSeasons({ tv }: { tv: TvDetails }) {
  const { canPlay, progress, start } = usePlayTitle(tv, 'tv', { prefetch: false });
  return (
    <Seasons
      tvId={tv.id}
      seasons={tv.seasons}
      onPlay={canPlay ? (ep, at) => start(ep, at) : undefined}
      progress={progress}
    />
  );
}
