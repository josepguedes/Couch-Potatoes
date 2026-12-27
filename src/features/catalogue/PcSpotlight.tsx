import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ambient } from '@/components/Ambient';
import { heroButton } from '@/components/ui/heroButton';
import { LoadingImage } from '@/components/ui/LoadingImage';
import { PlayButton } from '@/features/player/PlayButton';
import { useI18n } from '@/i18n/i18n';
import { inDesktopApp } from '@/lib/desktop';
import { useMovie, useTv } from '@/lib/tmdb/hooks';
import { heroImage } from '@/lib/tmdb/images';
import {
  detailsPath,
  kindOf,
  titleOf,
  yearOf,
  type MediaKind,
  type MediaSummary,
} from '@/lib/tmdb/types';
import { TitleArt } from './TitleArt';

const SLIDE_MS = 9000;
const HEIGHT = 'min-h-[max(34rem,86svh)] phone:max-md:portrait:min-h-[74svh]';

function Watch({ id, kind }: { id: number; kind: MediaKind }) {
  const movie = useMovie(kind === 'movie' ? id : null);
  const tv = useTv(kind === 'tv' ? id : null);
  const details = kind === 'movie' ? movie.data : tv.data;
  return details ? (
    <PlayButton details={details} kind={kind} restart="none" />
  ) : (
    <span aria-hidden className="bg-text/15 h-12 w-32 animate-pulse rounded-full" />
  );
}

/**
 * The top of a page on a computer: one title fills the screen and lights the page, and gives
 * way to the next after a while (not while the pointer is on its words or buttons).
 */
export function PcSpotlight({ items, kind }: { items: MediaSummary[]; kind: MediaKind }) {
  const { t } = useI18n();
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const count = items.length;
  const touchX = useRef<number | null>(null);

  useEffect(() => {
    if (count < 2 || held || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = setInterval(() => {
      if (!document.hidden) setIndex((i) => (i + 1) % count);
    }, SLIDE_MS);
    return () => clearInterval(id);
  }, [count, held]);

  if (count === 0) return <div className={`pc:-mt-30 pc:md:-mt-24 ${HEIGHT}`} />;
  const at = index % count;
  const item = items[at]!;
  const k = kindOf(item, kind);
  const hold = {
    onMouseEnter: () => setHeld(true),
    onMouseLeave: () => setHeld(false),
    onFocus: () => setHeld(true),
    onBlur: () => setHeld(false),
  };

  return (
    <section
      aria-roledescription="carousel"
      aria-label={t('home.heroLabel')}
      className="phone:mt-[calc(var(--under-bar)-var(--bar))] pc:-mt-30 pc:md:-mt-24 pc:lg:-mx-10 relative -mx-4 lg:-mx-8"
      // A finger goes to the next or the one before.
      onTouchStart={(e) => (touchX.current = e.touches[0]?.clientX ?? null)}
      onTouchEnd={(e) => {
        const from = touchX.current;
        const dx = (e.changedTouches[0]?.clientX ?? 0) - (from ?? 0);
        if (from !== null && count > 1 && Math.abs(dx) > 50)
          setIndex((at + (dx < 0 ? 1 : count - 1)) % count);
      }}
    >
      <Ambient path={item.backdrop_path} />
      <div className="cp-melt phone:max-md:portrait:bottom-[30%] pc:md:-left-18 absolute inset-0 overflow-hidden">
        {items.map((m, i) => {
          // Only the one showing and its neighbours: a dozen big pictures weigh on a phone.
          const near = [0, 1, count - 1].includes((i - at + count) % count);
          const image = near ? heroImage(m) : undefined;
          return (
            image && (
              <div
                key={m.id}
                aria-hidden
                className={`absolute inset-0 transition-opacity duration-[1400ms] ease-out ${i === at ? `opacity-100 ${inDesktopApp ? 'animate-[cp-drift_12s_steps(240)_both]' : ''}` : 'opacity-0'}`}
              >
                <LoadingImage
                  {...image}
                  potato="size-16"
                  alt=""
                  fetchPriority={i === 0 ? 'high' : 'low'}
                  loading={i === 0 ? 'eager' : 'lazy'}
                  className="size-full object-cover object-[center_20%]"
                />
              </div>
            )
          );
        })}
        <div className="from-bg/85 via-bg/35 phone:max-md:hidden absolute inset-0 bg-gradient-to-r to-transparent to-65%" />
      </div>

      <div
        className={`phone:max-md:items-center phone:max-md:text-center relative flex flex-col justify-end gap-8 px-4 pt-32 pb-10 lg:px-10 ${HEIGHT}`}
      >
        <div
          key={item.id}
          {...hold}
          className="phone:max-md:items-center flex max-w-xl flex-col items-start gap-5"
        >
          <TitleArt kind={k} id={item.id} name={titleOf(item)} />
          <div className="animate-[cp-rise_.7s_.1s_cubic-bezier(.22,1,.36,1)_both]">
            <p className="text-text/70 text-sm font-medium tabular-nums">
              {[
                t(k === 'movie' ? 'catalogue.movie' : 'catalogue.series'),
                yearOf(item),
                item.vote_average > 0 && `★ ${item.vote_average.toFixed(1)}`,
              ]
                .filter(Boolean)
                .join('\u2002·\u2002')}
            </p>
            <p className="text-text/85 mt-2.5 line-clamp-2 text-[17px] leading-relaxed text-pretty">
              {item.overview}
            </p>
          </div>
          <div className="mt-1 flex animate-[cp-rise_.7s_.18s_cubic-bezier(.22,1,.36,1)_both] items-center gap-3">
            <Watch id={item.id} kind={k} />
            <Link to={detailsPath(k, item.id)} className={heroButton.glass}>
              {t('home.moreInfo')}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
