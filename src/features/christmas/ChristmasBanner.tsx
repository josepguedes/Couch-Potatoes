import { PotatoLogo } from '@/components/PotatoLogo';
import { MediaRow } from '@/features/catalogue/MediaRow';
import { useI18n } from '@/i18n/i18n';
import { useNow } from '@/lib/clock';
import { useTmdb } from '@/lib/tmdb/hooks';
import type { MediaSummary, Paged } from '@/lib/tmdb/types';
import { untilChristmas, useChristmas } from './christmas';
import { svgUrl, winterScene } from './scene';

const SCENE = svgUrl(winterScene());
/** TMDB's "christmas" keyword. */
const CHRISTMAS_KEYWORD = 207317;
const ROW_ID = 'christmas-movies';

/** Days, hours and minutes to Christmas Day; a greeting once it has arrived. */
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
          className="flex min-w-14 flex-col items-center rounded-xl border border-white/15 bg-black/30 px-2.5 py-1.5 backdrop-blur-sm"
        >
          <span className="text-2xl leading-none font-black tabular-nums">{n}</span>
          <span className="text-[10px] font-semibold tracking-widest text-white/70 uppercase">
            {t(unit)}
          </span>
        </span>
      ))}
      <span className="ml-1 text-sm font-semibold text-white/80">{t('xmas.countdown')}</span>
    </div>
  );
}

function ChristmasMovies() {
  const { t } = useI18n();
  const { data, isPending, isError } = useTmdb<Paged<MediaSummary>>('discover/movie', {
    with_keywords: CHRISTMAS_KEYWORD,
    sort_by: 'popularity.desc',
    'vote_count.gte': 300,
  });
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

/** The festive hello on the home page: a snowy night, the countdown and Christmas films. */
export function ChristmasBanner() {
  const { t } = useI18n();
  if (!useChristmas()) return null;
  return (
    <>
      <section
        className="relative overflow-hidden rounded-3xl border border-white/10 bg-cover bg-right-bottom shadow-2xl shadow-black/40"
        style={{ backgroundImage: SCENE }}
      >
        {/* Keeps the words readable over the trees on narrow screens. */}
        <div className="absolute inset-0 bg-gradient-to-r from-black/55 via-black/20 to-transparent" />
        {/* Room under the words on phones, so the snow and trees are still seen. */}
        <div className="relative flex min-h-64 flex-col items-start justify-center gap-4 p-5 pb-24 sm:p-8 sm:pb-12 md:max-w-[62%]">
          <div className="flex items-center gap-3">
            <PotatoLogo className="size-14 shrink-0 drop-shadow-lg" />
            <div>
              <h2 className="text-xl leading-tight font-black drop-shadow sm:text-3xl">
                {t('xmas.title')}
              </h2>
              <p className="text-sm text-white/85 drop-shadow">{t('xmas.text')}</p>
            </div>
          </div>
          <Countdown />
          <button
            type="button"
            onClick={() =>
              document
                .getElementById(ROW_ID)
                ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
            }
            className="bg-accent text-bg hover:bg-accent-strong inline-flex h-11 items-center rounded-full px-6 text-sm font-bold shadow-lg shadow-black/40 transition-colors"
          >
            {t('xmas.cta')} ↓
          </button>
        </div>
      </section>
      <ChristmasMovies />
    </>
  );
}
