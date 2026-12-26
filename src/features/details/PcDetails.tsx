import { useState, type ReactNode } from 'react';
import { MediaRow } from '@/features/catalogue/MediaRow';
import { WatchedButton } from '@/features/library/WatchedButton';
import { WatchlistButton } from '@/features/library/WatchlistButton';
import { PlayButton } from '@/features/player/PlayButton';
import { usePlayTitle } from '@/features/player/usePlayTitle';
import { TMDB_REGION, useI18n } from '@/i18n/i18n';
import {
  titleOf,
  yearOf,
  type MediaKind,
  type MovieDetails,
  type TvDetails,
} from '@/lib/tmdb/types';
import { EpisodeBrowser } from './EpisodeBrowser';
import { certification, formatRuntime, pickTrailer } from './pick';
import { PcAbout } from './PcAbout';
import { PcTitleHero } from './PcTitleHero';
import { TrailerButton } from './TrailerButton';
import { useImdbRating } from './useImdbRating';

/** A title on a computer: what it is and Play, then all there is about it, in order. */
export function PcDetails({
  details,
  kind,
}: {
  details: MovieDetails | TvDetails;
  kind: MediaKind;
}) {
  const { t, lang } = useI18n();
  const title = titleOf(details);
  const tv = kind === 'tv' ? (details as TvDetails) : null;
  const movie = kind === 'movie' ? (details as MovieDetails) : null;
  const trailer = pickTrailer(details.videos?.results, lang);
  const age = certification(details, TMDB_REGION);
  const facts = [
    yearOf(details),
    movie ? formatRuntime(movie.runtime) : null,
    tv ? t('details.seasonCount', { n: tv.number_of_seasons }) : null,
    details.genres
      .slice(0, 3)
      .map((g) => g.name)
      .join(', '),
  ].filter(Boolean);
  const similar = (
    <MediaRow
      title={t('details.recommendations')}
      items={details.recommendations?.results}
      kind={kind}
    />
  );

  return (
    <article className="flex flex-col gap-14">
      <PcTitleHero kind={kind} id={details.id} name={title} pictures={details}>
        <div className="text-text/80 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm font-medium">
          <Score details={details} imdbId={movie?.imdb_id ?? details.external_ids?.imdb_id} />
          {facts.map((f) => (
            <span
              key={f}
              className="before:text-text/35 before:mr-2.5 before:content-['·'] first:before:hidden"
            >
              {f}
            </span>
          ))}
          {age && (
            <span className="border-text/35 ml-1 rounded-md border px-1.5 py-px text-xs font-semibold">
              {age}
            </span>
          )}
        </div>
        <p className="text-text/85 line-clamp-3 max-w-xl text-[17px] leading-relaxed text-pretty">
          {details.overview || t('details.noOverview')}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <PlayButton details={details} kind={kind} restart="icon" />
          <WatchlistButton tmdbId={details.id} mediaType={kind} round />
          {trailer && <TrailerButton video={trailer} title={title} round />}
          {movie && <WatchedButton tmdbId={details.id} round />}
        </div>
      </PcTitleHero>

      {tv ? (
        <Sections key={tv.id} tv={tv} similar={similar} />
      ) : (
        <>
          <PcAbout details={details} kind={kind} />
          {similar}
        </>
      )}
    </article>
  );
}

type Section = 'episodes' | 'about' | 'similar';

/** A series has a lot to show: its episodes first, the rest one click away. */
function Sections({ tv, similar }: { tv: TvDetails; similar: ReactNode }) {
  const { t } = useI18n();
  const [open, setOpen] = useState<Section>(tv.seasons.length ? 'episodes' : 'about');
  const sections: [Section, string][] = [
    ...(tv.seasons.length ? [['episodes', t('details.episodes')] as [Section, string]] : []),
    ['about', t('details.info')],
    ...(tv.recommendations?.results.length
      ? [['similar', t('details.similar')] as [Section, string]]
      : []),
  ];
  return (
    <div className="flex min-h-[70svh] flex-col gap-8">
      <div
        role="tablist"
        aria-label={titleOf(tv)}
        className="border-text/10 phone:max-sm:gap-6 flex [scrollbar-width:none] gap-9 overflow-x-auto border-b"
      >
        {sections.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={open === id}
            onClick={() => setOpen(id)}
            className={`relative pb-4 text-lg font-semibold tracking-[-0.01em] transition-colors after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full after:transition-[background-color,scale] after:duration-300 ${
              open === id
                ? 'text-text after:bg-accent'
                : 'text-muted hover:text-text after:scale-x-0 after:bg-transparent'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {/* Kept while the others are open: the season and page chosen stay. */}
      <div hidden={open !== 'episodes'}>
        <Episodes tv={tv} />
      </div>
      {open === 'about' && <PcAbout details={tv} kind="tv" />}
      {open === 'similar' && similar}
    </div>
  );
}

function Score({ details, imdbId }: { details: MovieDetails | TvDetails; imdbId?: string | null }) {
  const imdb = useImdbRating(imdbId)?.rating;
  const value = imdb ?? details.vote_average;
  if (!value) return null;
  const text = (
    <>
      <span className="text-accent">★</span> {value.toFixed(1)}
      {imdb ? ' IMDb' : ''}
    </>
  );
  return imdbId ? (
    <a
      href={`https://www.imdb.com/title/${imdbId}/`}
      target="_blank"
      rel="noreferrer noopener"
      className="font-semibold text-white hover:underline"
    >
      {text}
    </a>
  ) : (
    <span className="font-semibold text-white">{text}</span>
  );
}

function Episodes({ tv }: { tv: TvDetails }) {
  const { canPlay, progress, start } = usePlayTitle(tv, 'tv', { prefetch: false });
  return (
    <EpisodeBrowser
      tvId={tv.id}
      picture={tv.backdrop_path}
      seasons={tv.seasons}
      onPlay={canPlay ? (ep, at) => start(ep, at) : undefined}
      progress={progress}
    />
  );
}
