import { Link } from 'react-router-dom';
import { PotatoLogo } from '@/components/PotatoLogo';
import { LoadingImage } from '@/components/ui/LoadingImage';
import { MediaRow } from '@/features/catalogue/MediaRow';
import { useI18n } from '@/i18n/i18n';
import { useNow } from '@/lib/clock';
import { useTmdb } from '@/lib/tmdb/hooks';
import { tmdbImage } from '@/lib/tmdb/images';
import { detailsPath, titleOf, type MediaSummary, type Paged } from '@/lib/tmdb/types';
import { untilChristmas, useChristmas } from './christmas';

/** TMDB's "christmas" keyword. */
const CHRISTMAS_KEYWORD = 207317;
const ROW_ID = 'christmas-movies';

/** Days, hours and minutes to Christmas Day; nothing once it has arrived. */
function Countdown() {
  const { t } = useI18n();
  const left = untilChristmas(new Date(useNow(30_000)));
  if (!left) return null;
  const units = [
    [left.days, 'comingSoon.unit.d'],
    [left.hours, 'comingSoon.unit.h'],
    [left.minutes, 'comingSoon.unit.m'],
  ] as const;
  return (
    <div className="flex items-center gap-2" aria-label={t('xmas.countdown')}>
      {units.map(([n, unit]) => (
        <span
          key={unit}
          className="bg-bg/70 flex size-14 flex-col items-center justify-center rounded-2xl border border-white/10"
        >
          <span className="text-accent text-xl leading-none font-black tabular-nums">{n}</span>
          <span className="text-muted mt-1 text-[10px] font-semibold uppercase">{t(unit)}</span>
        </span>
      ))}
      <span className="text-text/80 ml-1 text-sm font-semibold">{t('xmas.countdown')}</span>
    </div>
  );
}

function useChristmasMovies() {
  return useTmdb<Paged<MediaSummary>>('discover/movie', {
    with_keywords: CHRISTMAS_KEYWORD,
    sort_by: 'popularity.desc',
    'vote_count.gte': 300,
  });
}

export function ChristmasMovies() {
  const { t } = useI18n();
  const { data, isPending, isError } = useChristmasMovies();
  return (
    <div id={ROW_ID} className="scroll-mt-24">
      <MediaRow
        title={`🎄 ${t('xmas.cta')}`}
        items={data?.results}
        kind="movie"
        loading={isPending}
        error={isError}
      />
    </div>
  );
}

/**
 * The festive hello on the home page: a scene from a Christmas film fills the card, with the
 * countdown, the film's name and a way to the rest of them.
 */
export function ChristmasBanner() {
  const christmas = useChristmas();
  return christmas ? <Festive /> : null;
}

function Festive() {
  const { t } = useI18n();
  const { data } = useChristmasMovies();
  // A different film each day, the same all day long.
  const withPicture = data?.results.filter((m) => m.backdrop_path).slice(0, 10) ?? [];
  const day = Math.floor(useNow(60 * 60_000) / 86_400_000);
  const film = withPicture.length ? withPicture[day % withPicture.length] : undefined;
  return (
    <>
      <section className="border-border/60 bg-surface relative isolate overflow-hidden rounded-3xl border">
        {film && (
          <LoadingImage
            src={tmdbImage(film.backdrop_path, 'w1280')!}
            alt=""
            loading="lazy"
            decoding="async"
            className="absolute inset-0 -z-20 size-full object-cover object-[center_30%]"
          />
        )}
        <div
          aria-hidden
          className="from-surface via-surface/85 to-surface/10 max-sm:via-surface/90 max-sm:to-surface/70 absolute inset-0 -z-10 bg-gradient-to-r"
        />
        <div
          aria-hidden
          className="via-accent absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-red-500 to-emerald-500"
        />
        <div className="flex min-h-72 max-w-xl flex-col items-start justify-center gap-4 p-6 sm:p-9">
          <p className="flex items-center gap-2 rounded-full border border-red-400/30 bg-red-500/15 py-1 pr-3 pl-1.5 text-xs font-bold tracking-widest text-red-200 uppercase">
            <PotatoLogo className="size-6" />
            {t('themes.christmas.name')}
          </p>
          <div>
            <h2 className="text-2xl leading-tight font-black tracking-tight text-balance sm:text-4xl">
              {t('xmas.title')}
            </h2>
            <p className="text-text/75 mt-2 text-sm sm:text-base">{t('xmas.text')}</p>
          </div>
          <Countdown />
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() =>
                document
                  .getElementById(ROW_ID)
                  ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
              }
              className="bg-accent text-bg hover:bg-accent-strong inline-flex h-11 items-center rounded-full px-6 text-sm font-bold transition-colors"
            >
              {t('xmas.cta')} ↓
            </button>
            {film && (
              <Link
                to={detailsPath('movie', film.id)}
                className="inline-flex h-11 max-w-64 items-center rounded-full border border-white/20 bg-white/10 px-5 text-sm font-semibold transition-colors hover:bg-white/20"
              >
                <span className="truncate">▶ {titleOf(film)}</span>
              </Link>
            )}
          </div>
        </div>
      </section>
      <ChristmasMovies />
    </>
  );
}
