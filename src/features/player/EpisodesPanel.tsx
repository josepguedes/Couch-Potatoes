import { useEffect, useRef, useState } from 'react';
import { Spinner } from '@/components/ui/Spinner';
import { inOrder, useSeasonName } from '@/features/details/seasonNames';
import { formatRuntime } from '@/features/details/pick';
import { useWatched } from '@/features/library/hooks';
import type { EpisodeRef } from '@/features/library/progress';
import { episodeAired, formatRelease } from '@/features/upcoming/release';
import { useI18n } from '@/i18n/i18n';
import { useSeason } from '@/lib/tmdb/hooks';
import { tmdbImage } from '@/lib/tmdb/images';
import type { SeasonSummary } from '@/lib/tmdb/types';
import { Icon } from './icons';

/** Over the video: every episode of the series, with the seasons one step back. */
export function EpisodesPanel({
  tvId,
  seasons,
  current,
  played,
  onPick,
  onEnter,
  onLeave,
}: {
  tvId: number;
  seasons: SeasonSummary[];
  current: EpisodeRef;
  /** How much of the current episode has been seen (0 to 1). */
  played: number;
  onPick: (ep: EpisodeRef) => void;
  onEnter: () => void;
  onLeave: () => void;
}) {
  const { t, lang } = useI18n();
  const nameOf = useSeasonName();
  const ordered = inOrder(seasons);
  const [season, setSeason] = useState(current.season);
  const [choosing, setChoosing] = useState(false);
  const { data, isPending, isError } = useSeason(tvId, season);
  const { isSeen } = useWatched(tvId, 'tv');
  const list = useRef<HTMLDivElement>(null);
  const episodes = data?.episodes ?? [];
  const shown = ordered.find((s) => s.season_number === season);

  // Opens on the episode being watched; another season opens at its start.
  const loaded = episodes.length > 0;
  useEffect(() => {
    const box = list.current;
    if (!box || choosing || !loaded) return;
    const row = box.querySelector<HTMLElement>('[aria-current="true"]');
    box.scrollTop = row ? row.offsetTop - box.clientHeight / 2 + row.offsetHeight / 2 : 0;
  }, [season, choosing, loaded]);

  return (
    <div
      role="dialog"
      aria-label={t('details.episodes')}
      onClick={(e) => e.stopPropagation()}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      className="cp-glass-light pc:right-10 pc:bottom-32 pc:h-[min(calc(100%-12rem),38rem)] pc:rounded-3xl absolute right-4 bottom-24 z-[60] flex h-[min(calc(100%-8rem),38rem)] w-[min(calc(100%-2rem),30rem)] origin-bottom-right animate-[cp-panel_.22s_cubic-bezier(.22,1,.36,1)] flex-col overflow-hidden rounded-2xl bg-neutral-950/90 text-white shadow-2xl ring-1 shadow-black/70 ring-white/10 backdrop-blur-xl"
    >
      <button
        type="button"
        disabled={ordered.length < 2}
        aria-expanded={choosing}
        onClick={() => setChoosing((v) => !v)}
        className="flex h-16 shrink-0 items-center gap-2 border-b border-white/10 px-5 text-left text-base font-semibold transition-colors enabled:hover:bg-white/5 disabled:cursor-default"
      >
        {ordered.length > 1 && (
          <Icon
            name="chevron"
            className={`size-5 text-white/70 transition-transform duration-200 ${choosing ? 'rotate-90' : 'rotate-180'}`}
          />
        )}
        <span className="flex-1">
          {choosing ? t('player.chooseSeason') : shown ? nameOf(shown) : t('details.episodes')}
        </span>
        {!choosing && shown && (
          <span className="text-xs font-medium text-white/50">
            {t('details.episodeCount', { n: episodes.length || shown.episode_count })}
          </span>
        )}
      </button>

      <div
        ref={list}
        className="relative flex-1 [scrollbar-color:rgb(255_255_255/.25)_transparent] overflow-y-auto overscroll-contain p-2"
      >
        {choosing ? (
          <ul className="animate-[cp-appear_.2s_ease-out]">
            {ordered.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => {
                    setSeason(s.season_number);
                    setChoosing(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-3.5 text-left text-sm transition-colors hover:bg-white/10 ${
                    s.season_number === season ? 'font-bold' : 'text-white/80'
                  }`}
                >
                  <Icon
                    name="check"
                    className={`text-accent size-5 ${s.season_number === season ? '' : 'invisible'}`}
                  />
                  <span className="flex-1">{nameOf(s)}</span>
                  {s.season_number === current.season && (
                    <span className="text-accent text-xs font-semibold">
                      {t('player.watchingNow')}
                    </span>
                  )}
                  <span className="text-xs font-normal text-white/50">
                    {t('details.episodeCount', { n: s.episode_count })}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : isPending ? (
          <div className="grid h-full place-items-center">
            <Spinner className="text-accent size-8" />
          </div>
        ) : isError ? (
          <p className="p-6 text-center text-sm text-white/60">{t('error.generic')}</p>
        ) : (
          <ol key={season} className="flex animate-[cp-appear_.2s_ease-out] flex-col gap-1">
            {episodes.map((ep) => {
              const on = season === current.season && ep.episode_number === current.episode;
              const aired = episodeAired(episodes, ep.episode_number);
              const seen = !on && isSeen(ep.season_number, ep.episode_number);
              const still = tmdbImage(ep.still_path, 'w300');
              return (
                <li key={ep.id} aria-current={on || undefined}>
                  <button
                    type="button"
                    disabled={!aired}
                    onClick={() => onPick({ season: ep.season_number, episode: ep.episode_number })}
                    className={`group flex w-full items-center gap-3.5 rounded-xl p-2 text-left transition-colors disabled:cursor-default disabled:opacity-50 ${
                      on ? 'bg-white/10' : 'enabled:hover:bg-white/10'
                    }`}
                  >
                    <span className="relative grid aspect-video w-36 shrink-0 place-items-center overflow-hidden rounded-lg bg-white/10">
                      {still ? (
                        <img
                          src={still}
                          alt=""
                          loading="lazy"
                          className={`absolute inset-0 size-full object-cover transition-transform duration-500 ease-[cubic-bezier(.22,1,.36,1)] group-enabled:group-hover:scale-105 ${seen ? 'opacity-50' : ''}`}
                        />
                      ) : (
                        <span className="text-2xl font-black text-white/20">
                          {ep.episode_number}
                        </span>
                      )}
                      {!aired ? (
                        <Icon name="lock" className="relative size-6" />
                      ) : (
                        !on && (
                          <span className="relative grid size-9 place-items-center rounded-full bg-white text-black opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                            <Icon name="play" className="size-5" />
                          </span>
                        )
                      )}
                      {seen && (
                        <span className="bg-accent text-bg absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full">
                          <Icon name="check" className="size-3.5" />
                        </span>
                      )}
                      {on && (
                        <span className="absolute inset-x-0 bottom-0 h-1 bg-white/25">
                          <span
                            className="bg-accent block h-full"
                            style={{ width: `${Math.min(1, played) * 100}%` }}
                          />
                        </span>
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-1 text-sm font-semibold">
                        {ep.episode_number}. {ep.name}
                      </span>
                      <span
                        className={`mt-0.5 block text-xs ${on ? 'text-accent font-semibold' : 'text-white/50'}`}
                      >
                        {on
                          ? t('player.watchingNow')
                          : !aired && ep.air_date
                            ? formatRelease(ep.air_date, lang)
                            : formatRuntime(ep.runtime)}
                      </span>
                      {ep.overview && aired && (
                        <span className="mt-1 line-clamp-2 text-xs leading-snug text-white/65">
                          {ep.overview}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}
