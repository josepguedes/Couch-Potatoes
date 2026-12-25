import type { ReactNode } from 'react';
import { useI18n } from '@/i18n/i18n';
import type { MovieDetails, TvDetails } from '@/lib/tmdb/types';
import { useFacts } from './useFacts';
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

/** Score + the facts people look for: who made it, when, where, how much it earned. */
export function Facts({
  details,
  kind,
}: {
  details: MovieDetails | TvDetails;
  kind: 'movie' | 'tv';
}) {
  const { t, lang } = useI18n();
  const facts = useFacts(details, kind);
  const imdb = (details as MovieDetails).imdb_id ?? details.external_ids?.imdb_id;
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
        {facts.map((f) => (
          <Row key={f.id} label={f.label}>
            {f.value}
          </Row>
        ))}
      </dl>
    </section>
  );
}
