import { useEffect, useRef, useState } from 'react';
import { LoadingImage } from '@/components/ui/LoadingImage';
import { LogoLoader } from '@/components/ui/LogoLoader';
import { heroButton } from '@/components/ui/heroButton';
import { Icon } from '@/features/player/icons';
import { WatchlistButton } from '@/features/library/WatchlistButton';
import { PlayButton } from '@/features/player/PlayButton';
import { useI18n } from '@/i18n/i18n';
import { useMovie, useTv } from '@/lib/tmdb/hooks';
import { onPhone } from '@/lib/phone';
import { heroImage, tmdbImage } from '@/lib/tmdb/images';
import { kindOf, titleOf, yearOf, type MediaSummary } from '@/lib/tmdb/types';
import { InfoDialog } from './InfoDialog';
import { Rating } from './PosterCard';

const SLIDE_MS = 5000;

/** A phone held upright shows the poster, which fills it; a backdrop would be cut to a strip. */
function slideImage(m: MediaSummary) {
  const tall = onPhone && window.innerWidth < window.innerHeight && window.innerWidth < 768;
  const poster = tall ? tmdbImage(m.poster_path, 'w780') : undefined;
  return poster ? { src: poster } : heroImage(m);
}

const WatchSkeleton = () => (
  <span
    aria-hidden
    className="col-span-2 h-12 w-36 animate-pulse rounded-full bg-white/15 sm:col-auto"
  />
);

/** "Watch" for the title on screen: the same button as on its page, once its details are in. */
function MovieWatch({ id }: { id: number }) {
  const { data } = useMovie(id);
  return data ? <PlayButton details={data} kind="movie" /> : <WatchSkeleton />;
}
function TvWatch({ id }: { id: number }) {
  const { data } = useTv(id);
  return data ? <PlayButton details={data} kind="tv" /> : <WatchSkeleton />;
}

/** The top of the home page: a few trending titles that change by themselves. */
export function Hero({ items }: { items: MediaSummary[] }) {
  const { t } = useI18n();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  /** Where a swipe began. */
  const touchX = useRef<number | null>(null);
  const count = items.length;
  const reduceMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  // Moves on every few seconds; stops while the pointer or focus is on it, or the tab is hidden.
  useEffect(() => {
    if (count < 2 || paused || infoOpen || reduceMotion) return;
    const id = setTimeout(() => {
      if (!document.hidden) setIndex((i) => (i + 1) % count);
    }, SLIDE_MS);
    return () => clearTimeout(id);
  }, [index, count, paused, infoOpen, reduceMotion]);

  if (count === 0) {
    return (
      <div className="bg-surface phone:mt-(--under-bar) phone:-order-2 -mx-4 -mt-20 grid h-[62svh] place-items-center lg:-mx-8">
        <LogoLoader />
      </div>
    );
  }

  const item = items[index % count]!;
  const kind = kindOf(item, 'movie');
  return (
    <section
      className="phone:mt-(--under-bar) phone:-order-2 relative -mx-4 -mt-20 overflow-hidden lg:-mx-8"
      onTouchStart={(e) => (touchX.current = e.touches[0]?.clientX ?? null)}
      onTouchEnd={(e) => {
        const moved = (e.changedTouches[0]?.clientX ?? 0) - (touchX.current ?? NaN);
        if (Math.abs(moved) > 50) setIndex((i) => (i + (moved < 0 ? 1 : count - 1)) % count);
        touchX.current = null;
      }}
      aria-roledescription="carousel"
      aria-label={t('home.heroLabel')}
      // A tap also counts as the pointer coming in, and nothing ever says it left.
      onMouseEnter={() => !onPhone && setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => !onPhone && setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {items.map((m, i) => {
        const image = slideImage(m);
        return (
          image && (
            <div
              key={m.id}
              aria-hidden={i !== index}
              className={`absolute inset-0 transition-opacity duration-1000 ${i === index ? 'opacity-100' : 'opacity-0'}`}
            >
              <LoadingImage
                {...image}
                potato="phone:hidden size-16"
                alt=""
                fetchPriority={i === 0 ? 'high' : 'low'}
                loading={i === 0 ? 'eager' : 'lazy'}
                className={`phone:max-md:object-top size-full object-cover object-[65%_center] transition-transform duration-[6000ms] ease-out sm:object-top ${
                  i === index ? 'scale-110' : 'scale-100'
                }`}
              />
            </div>
          )
        );
      })}
      <div className="from-bg via-bg/60 to-bg/10 phone:max-md:via-bg/25 phone:max-md:to-transparent absolute inset-0 bg-gradient-to-t" />
      <div className="from-bg/90 via-bg/30 max-sm:from-bg/50 phone:max-md:hidden absolute inset-0 bg-gradient-to-r to-transparent" />

      <div
        key={item.id}
        className="phone:max-md:portrait:min-h-[calc(78svh-var(--clear)+min(0.5rem,env(safe-area-inset-top)))] phone:max-md:items-center phone:max-md:text-center relative flex min-h-[62svh] max-w-3xl animate-[cp-rise_.7s_ease-out] flex-col justify-end gap-3 px-4 pt-24 pb-14 sm:min-h-[68svh] sm:pb-16 lg:min-h-[74svh] lg:px-8 lg:pb-20 2xl:max-w-4xl [@media(max-height:500px)]:pt-8 [@media(max-height:500px)]:pb-12"
      >
        <p className="text-accent text-xs font-semibold tracking-widest uppercase">
          {t('home.heroLabel')}
        </p>
        <h1 className="text-3xl leading-tight font-extrabold drop-shadow sm:text-5xl lg:text-6xl 2xl:text-7xl [@media(max-height:500px)]:line-clamp-2 [@media(max-height:500px)]:text-3xl!">
          {titleOf(item)}
        </h1>
        <div className="text-muted flex flex-wrap items-center gap-3 text-sm sm:text-base">
          <Rating value={item.vote_average} />
          <span>{yearOf(item)}</span>
          <span>{t(kind === 'movie' ? 'catalogue.movie' : 'catalogue.series')}</span>
        </div>
        <p className="text-text/90 phone:max-md:hidden line-clamp-3 max-w-2xl text-sm sm:text-base lg:line-clamp-4 lg:text-lg [@media(max-height:500px)]:hidden">
          {item.overview}
        </p>
        <div className="phone:max-md:w-full mt-3 grid max-w-md grid-cols-2 gap-3 sm:flex sm:max-w-none sm:flex-wrap sm:items-center">
          {kind === 'movie' ? <MovieWatch id={item.id} /> : <TvWatch id={item.id} />}
          <button type="button" onClick={() => setInfoOpen(true)} className={heroButton.glass}>
            <Icon name="info" className="size-5" />
            {t('home.moreInfo')}
          </button>
          <WatchlistButton tmdbId={item.id} mediaType={kind} />
        </div>
      </div>

      {infoOpen && <InfoDialog item={item} onClose={() => setInfoOpen(false)} />}

      {count > 1 && (
        <div className="phone:max-md:justify-center absolute inset-x-0 bottom-4 flex justify-start gap-2 px-4 lg:px-8">
          {items.map((m, i) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={titleOf(m)}
              aria-current={i === index}
              className="group phone:max-md:w-6 h-5 w-10 py-2"
            >
              <span className="block h-1 overflow-hidden rounded-full bg-white/25 group-hover:bg-white/40">
                <span
                  key={i === index ? `on-${index}-${paused}` : 'off'}
                  className={`block h-full rounded-full bg-white ${
                    i < index ? 'w-full' : i === index ? '' : 'w-0'
                  }`}
                  style={
                    i === index && !reduceMotion
                      ? {
                          width: paused ? '100%' : undefined,
                          animation: paused ? undefined : `cp-fill ${SLIDE_MS}ms linear forwards`,
                        }
                      : i === index
                        ? { width: '100%' }
                        : undefined
                  }
                />
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
