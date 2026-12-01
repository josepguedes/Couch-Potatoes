import type { ReactNode } from 'react';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/en';
import { dateOf, type CrewMember, type MovieDetails, type TvDetails } from '@/lib/tmdb/types';
import { formatRuntime } from './pick';
import { useImdbRating } from './useImdbRating';

const compact = (n: number, lang: string) =>
  new Intl.NumberFormat(lang, { notation: 'compact', maximumFractionDigits: 1 }).format(n);

/** One rating, as a card: a big number, what it is, how many votes. */
function ScoreCard({
  tone,
  label,
  value,
  votes,
  href,
}: {
  tone: 'imdb' | 'tmdb';
  label: string;
  value: string;
  votes?: string;
  href?: string;
}) {
  const box = `flex min-w-40 flex-1 items-center gap-3 rounded-xl border px-4 py-3 sm:flex-none ${
    tone === 'imdb'
      ? 'border-yellow-400/30 bg-yellow-400/10'
      : 'border-emerald-400/30 bg-emerald-400/10'
  } ${href ? 'transition-colors hover:bg-yellow-400/20' : ''}`;
  const body = (
    <>
      <span
        className={`rounded px-1.5 py-0.5 text-[11px] font-black tracking-tight ${
          tone === 'imdb' ? 'bg-yellow-400 text-black' : 'bg-emerald-400 text-black'
        }`}
      >
        {label}
      </span>
      <span className="flex flex-col leading-none">
        <span className="text-2xl font-extrabold tabular-nums">
          {value}
          <span className="text-muted text-sm font-semibold">/10</span>
        </span>
        {votes && <span className="text-muted mt-1 text-xs tabular-nums">{votes}</span>}
      </span>
    </>
  );
  return href ? (
    <a href={href} target="_blank" rel="noreferrer noopener" className={box}>
      {body}
    </a>
  ) : (
    <div className={box}>{body}</div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="border-border flex items-baseline justify-between gap-4 border-b py-2.5 text-sm">
      <dt className="text-muted shrink-0">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  );
}

const names = (list: { name: string }[] | undefined, max = 3) =>
  (list ?? [])
    .slice(0, max)
    .map((x) => x.name)
    .join(', ');

const crewWith = (crew: CrewMember[] | undefined, job: string) =>
  (crew ?? []).filter((c) => c.job === job || c.jobs?.some((j) => j.job === job));

function money(n: number | undefined, lang: string) {
  if (!n) return null;
  return new Intl.NumberFormat(lang, {
    style: 'currency',
    currency: 'USD',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(n);
}

const STATUS: Record<string, MessageKey> = {
  Released: 'details.status.released',
  'Post Production': 'details.status.post',
  'In Production': 'details.status.inProduction',
  Planned: 'details.status.planned',
  Rumored: 'details.status.rumored',
  'Returning Series': 'details.status.returning',
  Ended: 'details.status.ended',
  Canceled: 'details.status.canceled',
};

/** Score + the facts people look for: who made it, when, where, how much it earned. */
export function Facts({
  details,
  kind,
}: {
  details: MovieDetails | TvDetails;
  kind: 'movie' | 'tv';
}) {
  const { t, lang } = useI18n();
  const movie = kind === 'movie' ? (details as MovieDetails) : null;
  const tv = kind === 'tv' ? (details as TvDetails) : null;
  const crew = movie?.credits?.crew ?? tv?.aggregate_credits?.crew;

  const directors = movie ? names(crewWith(crew, 'Director'), 3) : names(tv?.created_by, 3);
  const writers = movie
    ? names(
        crewWith(crew, 'Screenplay')
          .concat(crewWith(crew, 'Writer'))
          .filter((c, i, a) => a.findIndex((x) => x.id === c.id) === i),
        3,
      )
    : '';
  const language = details.original_language
    ? (new Intl.DisplayNames([lang], { type: 'language' }).of(details.original_language) ??
      details.original_language)
    : null;
  const released = dateOf(details)
    ? new Date(dateOf(details) + 'T12:00:00').toLocaleDateString(lang, { dateStyle: 'long' })
    : null;
  const imdb = movie?.imdb_id ?? details.external_ids?.imdb_id;
  const status = details.status ? t(STATUS[details.status] ?? 'details.status.released') : null;
  const runtime = movie
    ? formatRuntime(movie.runtime)
    : tv?.episode_run_time?.[0]
      ? `${tv.episode_run_time[0]} min`
      : null;
  const budget = money(movie?.budget, lang);
  const revenue = money(movie?.revenue, lang);
  const companies = (details.production_companies ?? []).slice(0, 4);

  const imdbRating = useImdbRating(imdb);

  return (
    <section className="flex flex-col gap-5">
      <h2 className="text-lg font-semibold sm:text-xl">{t('details.info')}</h2>

      <div className="flex flex-wrap gap-3">
        {imdbRating?.rating ? (
          <ScoreCard
            tone="imdb"
            label="IMDb"
            value={imdbRating.rating.toFixed(1)}
            votes={
              imdbRating.votes
                ? t('details.votes', { n: compact(imdbRating.votes, lang) })
                : undefined
            }
            href={imdb ? `https://www.imdb.com/title/${imdb}/` : undefined}
          />
        ) : (
          imdb && (
            <a
              href={`https://www.imdb.com/title/${imdb}/`}
              target="_blank"
              rel="noreferrer noopener"
              className="flex min-w-40 flex-1 items-center gap-3 rounded-xl border border-yellow-400/30 bg-yellow-400/10 px-4 py-3 transition-colors hover:bg-yellow-400/20 sm:flex-none"
            >
              <span className="rounded bg-yellow-400 px-1.5 py-0.5 text-[11px] font-black text-black">
                IMDb
              </span>
              <span className="text-sm font-semibold">{t('details.openImdb')} ↗</span>
            </a>
          )
        )}
        {details.vote_average > 0 && (
          <ScoreCard
            tone="tmdb"
            label="TMDB"
            value={details.vote_average.toFixed(1)}
            votes={t('details.votes', { n: compact(details.vote_count, lang) })}
          />
        )}
      </div>

      <dl className="grid gap-x-10 md:grid-cols-2">
        {directors && (
          <Row label={t(movie ? 'details.director' : 'details.createdBy')}>{directors}</Row>
        )}
        {writers && <Row label={t('details.writers')}>{writers}</Row>}
        {released && (
          <Row label={t(movie ? 'details.releaseDate' : 'details.firstAired')}>{released}</Row>
        )}
        {status && <Row label={t('details.status')}>{status}</Row>}
        {runtime && (
          <Row label={t(movie ? 'details.runtime' : 'details.episodeRuntime')}>{runtime}</Row>
        )}
        {tv && (
          <Row label={t('details.episodes')}>
            {t('details.seasonsEpisodes', { s: tv.number_of_seasons, e: tv.number_of_episodes })}
          </Row>
        )}
        {language && <Row label={t('details.language')}>{language}</Row>}
        {details.production_countries?.length ? (
          <Row label={t('details.country')}>{names(details.production_countries, 2)}</Row>
        ) : null}
        {tv?.networks?.length ? (
          <Row label={t('details.network')}>{names(tv.networks, 2)}</Row>
        ) : null}
        {budget && <Row label={t('details.budget')}>{budget}</Row>}
        {revenue && <Row label={t('details.revenue')}>{revenue}</Row>}
        {companies.length > 0 && <Row label={t('details.studios')}>{names(companies, 3)}</Row>}
      </dl>
    </section>
  );
}
