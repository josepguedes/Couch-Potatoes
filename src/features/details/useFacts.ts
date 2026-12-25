import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/en';
import { dateOf, type CrewMember, type MovieDetails, type TvDetails } from '@/lib/tmdb/types';
import { formatRuntime } from './pick';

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

export type Fact = { id: string; label: string; value: string };

/** What people look for about a title: who made it, when, where, how much it earned. */
export function useFacts(details: MovieDetails | TvDetails, kind: 'movie' | 'tv'): Fact[] {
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
  const status = details.status ? t(STATUS[details.status] ?? 'details.status.released') : null;
  const runtime = movie
    ? formatRuntime(movie.runtime)
    : tv?.episode_run_time?.[0]
      ? `${tv.episode_run_time[0]} min`
      : null;
  const budget = money(movie?.budget, lang);
  const revenue = money(movie?.revenue, lang);
  const companies = (details.production_companies ?? []).slice(0, 4);

  const facts: [string, MessageKey, string | null][] = [
    ['by', movie ? 'details.director' : 'details.createdBy', directors],
    ['writers', 'details.writers', writers],
    ['date', movie ? 'details.releaseDate' : 'details.firstAired', released],
    ['status', 'details.status', status],
    ['runtime', movie ? 'details.runtime' : 'details.episodeRuntime', runtime],
    [
      'episodes',
      'details.episodes',
      tv && t('details.seasonsEpisodes', { s: tv.number_of_seasons, e: tv.number_of_episodes }),
    ],
    ['language', 'details.language', language],
    ['country', 'details.country', names(details.production_countries, 2)],
    ['network', 'details.network', names(tv?.networks, 2)],
    ['budget', 'details.budget', budget],
    ['revenue', 'details.revenue', revenue],
    ['studios', 'details.studios', names(companies, 3)],
  ];
  return facts.flatMap(([id, label, value]) => (value ? [{ id, label: t(label), value }] : []));
}
