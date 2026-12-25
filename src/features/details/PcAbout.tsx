import { useState } from 'react';
import { LoadingImage } from '@/components/ui/LoadingImage';
import { useI18n } from '@/i18n/i18n';
import { initials } from '@/lib/avatar';
import { tmdbImage } from '@/lib/tmdb/images';
import type { CastMember, MediaKind, MovieDetails, TvDetails } from '@/lib/tmdb/types';
import { useFacts } from './useFacts';
import { useImdbRating } from './useImdbRating';

/** Longer than this the story is cut at the top of the page: here it is whole. */
const LONG_STORY = 270;
const FIRST_CAST = 12;

/** About a title: the story and who is in it on the left, the facts in one list on the right. */
export function PcAbout({ details, kind }: { details: MovieDetails | TvDetails; kind: MediaKind }) {
  const { t } = useI18n();
  const cast =
    kind === 'movie'
      ? (details as MovieDetails).credits?.cast
      : (details as TvDetails).aggregate_credits?.cast;
  const story = details.overview.length > LONG_STORY ? details.overview : null;
  return (
    <section
      aria-label={t('details.info')}
      className="grid items-start gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,1fr)_23rem]"
    >
      <div className="flex min-w-0 flex-col gap-10">
        {(details.tagline || story) && (
          <div className="flex max-w-3xl flex-col gap-3">
            {details.tagline && (
              <p className="text-xl font-semibold tracking-[-0.01em] text-balance">
                {details.tagline}
              </p>
            )}
            {story && <p className="text-text/75 leading-relaxed text-pretty">{story}</p>}
          </div>
        )}
        <Cast people={cast} />
      </div>
      <FactList details={details} kind={kind} />
    </section>
  );
}

function Cast({ people }: { people: CastMember[] | undefined }) {
  const { t } = useI18n();
  const [all, setAll] = useState(false);
  if (!people?.length) return null;
  const most = people.slice(0, 48);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-baseline justify-between gap-6">
        <h2 className="text-2xl font-semibold tracking-[-0.02em]">{t('details.cast')}</h2>
        {most.length > FIRST_CAST && (
          <button
            type="button"
            aria-expanded={all}
            onClick={() => setAll((v) => !v)}
            className="text-muted hover:text-text text-sm font-semibold transition-colors"
          >
            {all ? t('details.castLess') : t('details.castAll', { n: most.length })}
          </button>
        )}
      </div>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-x-6 gap-y-5">
        {(all ? most : most.slice(0, FIRST_CAST)).map((p) => {
          const photo = tmdbImage(p.profile_path, 'w185');
          const role = p.character ?? p.roles?.[0]?.character;
          return (
            <li key={p.id} className="flex min-w-0 items-center gap-4">
              <span className="bg-surface-2 text-muted relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-2xl text-sm font-semibold">
                {photo ? (
                  <LoadingImage
                    src={photo}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="size-full object-cover object-[center_20%]"
                  />
                ) : (
                  initials(p.name)
                )}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{p.name}</span>
                {role && <span className="text-muted block truncate text-xs">{role}</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function FactList({ details, kind }: { details: MovieDetails | TvDetails; kind: MediaKind }) {
  const { t, lang } = useI18n();
  // How long a film is, is already next to its name.
  const facts = useFacts(details, kind).filter((f) => kind === 'tv' || f.id !== 'runtime');
  const imdbId = (details as MovieDetails).imdb_id ?? details.external_ids?.imdb_id;
  const imdb = useImdbRating(imdbId);
  const score = imdb?.rating ?? details.vote_average;
  const votes = imdb?.rating ? imdb.votes : details.vote_count;
  return (
    <aside className="bg-text/[0.05] rounded-3xl p-7">
      {score > 0 && (
        <div className="border-text/10 mb-5 flex items-center justify-between gap-4 border-b pb-5">
          <p className="flex items-center gap-3">
            <span className="text-accent text-3xl leading-none">★</span>
            <span className="text-3xl leading-none font-semibold tracking-tight">
              {score.toFixed(1)}
            </span>
            {votes ? (
              <span className="text-muted text-sm tabular-nums">
                {t('details.votes', {
                  n: new Intl.NumberFormat(lang, {
                    notation: 'compact',
                    maximumFractionDigits: 1,
                  }).format(votes),
                })}
              </span>
            ) : null}
          </p>
          {imdbId && (
            <a
              href={`https://www.imdb.com/title/${imdbId}/`}
              target="_blank"
              rel="noreferrer noopener"
              aria-label={t('details.openImdb')}
              className="bg-text/10 hover:bg-text/20 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors"
            >
              IMDb ↗
            </a>
          )}
        </div>
      )}
      <dl className="flex flex-col gap-3.5 text-sm">
        {facts.map((f) => (
          <div key={f.id} className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-4">
            <dt className="text-muted">{f.label}</dt>
            <dd className="font-medium text-pretty">{f.value}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}
