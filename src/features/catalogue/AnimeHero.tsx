import { useEffect, useState } from 'react';
import { LoadingImage } from '@/components/ui/LoadingImage';
import { heroButton } from '@/components/ui/heroButton';
import { WatchlistButton } from '@/features/library/WatchlistButton';
import { PlayButton } from '@/features/player/PlayButton';
import { Icon } from '@/features/player/icons';
import { Countdown } from '@/features/upcoming/Countdown';
import { isoDay } from '@/features/upcoming/release';
import { useI18n } from '@/i18n/i18n';
import { useNow } from '@/lib/clock';
import { LIVE_MS, useTv } from '@/lib/tmdb/hooks';
import { onPhone } from '@/lib/phone';
import { titleOf, yearOf, type Episode, type MediaSummary } from '@/lib/tmdb/types';
import { InfoDialog } from './InfoDialog';
import { Rating } from './PosterCard';
import { slideImage } from './slideImage';

const SLIDE_MS = 5000;

/**
 * Anime titles run from "Naruto" to a whole sentence: the longer the title, the smaller the
 * letters, so every slide has a headline of about the same size on screen.
 */
function titleSize(title: string): string {
  const n = title.length;
  if (n <= 16) return 'text-4xl sm:text-6xl lg:text-7xl';
  if (n <= 30) return 'text-3xl sm:text-5xl lg:text-6xl';
  if (n <= 50) return 'text-2xl sm:text-4xl lg:text-5xl';
  return 'text-xl sm:text-3xl lg:text-4xl';
}

/** An episode counts as "out" for a few weeks after it airs. */
const RECENT_DAYS = 10;

/** What is out and what is next for an anime, from its details. */
function useEpisodes(id: number) {
  // Looked at again every half hour, and the clock ticks, so an episode that comes out
  // (or the day turning over) shows up without reloading.
  const { data } = useTv(id, LIVE_MS);
  const now = useNow(60_000);
  const today = isoDay(new Date(now));
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate() - RECENT_DAYS);
  const last = data?.last_episode_to_air;
  const next = data?.next_episode_to_air;
  return {
    details: data,
    out: last?.air_date && last.air_date <= today && last.air_date >= isoDay(cutoff) ? last : null,
    next: next?.air_date && next.air_date > today ? next : null,
  };
}

const epTag = (e: Episode) => `S${e.season_number} · E${e.episode_number}`;

function Watch({ id }: { id: number }) {
  const { t } = useI18n();
  const { details } = useEpisodes(id);
  return details ? (
    <PlayButton details={details} kind="tv" label={t('anime.watchNow')} />
  ) : (
    <span aria-hidden className="h-12 w-36 animate-pulse rounded-full bg-white/15" />
  );
}

/** "Today", "yesterday", "3 days ago" for an air date. */
function useDaysAgo() {
  const { lang } = useI18n();
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
  return (iso: string) => {
    const days = Math.round(
      (new Date(`${isoDay()}T12:00:00`).getTime() - new Date(`${iso}T12:00:00`).getTime()) /
        86_400_000,
    );
    return rtf.format(-days, 'day');
  };
}

/**
 * Under the title: when an episode is out, a bold "New episode to watch" with the episode
 * itself; when another is on the way, how long until it comes.
 */
function EpisodeStatus({ id }: { id: number }) {
  const { t } = useI18n();
  const { out, next } = useEpisodes(id);
  const ago = useDaysAgo();
  if (!out && !next) return null;
  return (
    <div className="mt-1 flex flex-col gap-3">
      {out && (
        <div className="flex flex-col gap-1">
          <p className="text-accent text-2xl leading-none font-black tracking-tight uppercase drop-shadow sm:text-4xl">
            {t('anime.newEpisodeOut')}
          </p>
          <p className="text-text/90 text-sm font-semibold sm:text-base">
            {epTag(out)}
            {out.name ? ` · ${out.name}` : ''}
            <span className="text-muted font-normal capitalize"> · {ago(out.air_date!)}</span>
          </p>
        </div>
      )}
      {next && (
        <p className="text-muted flex flex-wrap items-center gap-x-2 text-sm">
          <span>
            {t('anime.nextEpisode')} {epTag(next)}
          </span>
          <span className="text-text font-bold">
            <Countdown date={next.air_date!} />
          </span>
        </p>
      )}
    </div>
  );
}

/**
 * The top of the anime page: one big spotlight, with the other trending anime as a
 * clickable list beside it (a strip under it on phones).
 */
export function AnimeHero({ items }: { items: MediaSummary[] }) {
  const { t } = useI18n();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const count = items.length;

  const reduceMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  // Moves on by itself, like the movies carousel; stops while the pointer is on it.
  useEffect(() => {
    if (count < 2 || paused || infoOpen || reduceMotion) return;
    const id = setTimeout(() => setIndex((i) => (i + 1) % count), SLIDE_MS);
    return () => clearTimeout(id);
  }, [index, count, paused, infoOpen, reduceMotion]);

  if (count === 0) return null;
  const item = items[index % count]!;

  return (
    <section
      aria-label={t('anime.trendingNow')}
      className="phone:mt-(--under-bar) relative -mx-4 -mt-6 overflow-hidden lg:-mx-8"
      onMouseEnter={() => !onPhone && setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {items.map((m, i) => {
        const image = slideImage(m);
        return (
          image && (
            <div
              key={m.id}
              aria-hidden={i !== index}
              className={`absolute inset-0 transition-opacity duration-1000 ${
                i === index ? 'opacity-100' : 'opacity-0'
              }`}
            >
              <LoadingImage
                {...image}
                potato="size-16"
                alt=""
                fetchPriority={i === 0 ? 'high' : 'low'}
                loading={i === 0 ? 'eager' : 'lazy'}
                className={`phone:max-md:object-top size-full object-cover object-[65%_center] transition-transform duration-[6000ms] ease-out sm:object-top ${
                  i === index ? 'phone:scale-100 scale-110' : 'scale-100'
                }`}
              />
            </div>
          )
        );
      })}
      <div className="from-bg via-bg/50 phone:max-md:from-20% phone:max-md:via-bg/75 phone:max-md:via-55% phone:max-md:to-85% absolute inset-0 bg-gradient-to-t to-transparent" />
      <div className="from-bg via-bg/60 phone:max-md:hidden absolute inset-0 bg-gradient-to-r to-transparent" />
      {/* A tint of the page's colour, so it doesn't look like the movie carousel. */}
      <div className="from-accent/25 absolute inset-0 bg-gradient-to-br via-transparent to-fuchsia-600/25 mix-blend-soft-light" />
      <span
        aria-hidden
        className="text-accent/20 pointer-events-none absolute top-20 right-6 hidden text-8xl leading-none font-black select-none [writing-mode:vertical-rl] xl:block"
      >
        アニメ
      </span>

      <div className="phone:max-md:portrait:min-h-(--hero) relative flex min-h-[64svh] items-end px-4 pt-24 pb-14 sm:min-h-[68svh] sm:pb-16 lg:min-h-[74svh] lg:px-8 lg:pb-20 [@media(max-height:500px)]:pt-8 [@media(max-height:500px)]:pb-12">
        <div key={item.id} className="flex max-w-2xl animate-[cp-rise_.7s_ease-out] flex-col gap-3">
          <p className="text-accent flex items-center gap-2 text-xs font-bold tracking-[0.25em] uppercase">
            <span aria-hidden className="bg-accent h-px w-8" />
            ANIME
          </p>
          <h1
            className={`${titleSize(titleOf(item))} line-clamp-3 leading-[1.08] font-extrabold tracking-tight text-balance break-words drop-shadow [@media(max-height:500px)]:line-clamp-2 [@media(max-height:500px)]:text-3xl!`}
          >
            {titleOf(item)}
          </h1>
          <div className="text-muted flex flex-wrap items-center gap-3 text-sm">
            <Rating value={item.vote_average} />
            <span>{yearOf(item)}</span>
          </div>
          <p className="text-text/90 phone:max-md:line-clamp-2 phone:[@media(max-height:620px)]:hidden line-clamp-3 max-w-xl text-sm sm:text-base [@media(max-height:500px)]:hidden">
            {item.overview}
          </p>
          <EpisodeStatus id={item.id} />
          <div className="phone:max-md:grid phone:max-md:grid-cols-2 mt-2 flex flex-wrap items-center gap-3">
            <Watch id={item.id} />
            <button type="button" onClick={() => setInfoOpen(true)} className={heroButton.glass}>
              <Icon name="info" className="size-5" />
              {t('home.moreInfo')}
            </button>
            <WatchlistButton tmdbId={item.id} mediaType="tv" />
          </div>
        </div>
      </div>

      {infoOpen && <InfoDialog item={item} onClose={() => setInfoOpen(false)} />}

      {count > 1 && (
        <div className="absolute inset-x-0 bottom-4 flex justify-start gap-2 px-4 lg:px-8">
          {items.map((m, i) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={titleOf(m)}
              aria-current={i === index}
              className="group h-5 w-10 py-2"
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
