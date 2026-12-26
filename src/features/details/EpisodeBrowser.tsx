import { useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { LoadingImage } from '@/components/ui/LoadingImage';
import { NavIcon } from '@/components/NavIcons';
import { useWatched } from '@/features/library/hooks';
import { canResume, type EpisodeRef } from '@/features/library/progress';
import { Icon } from '@/features/player/icons';
import { Countdown } from '@/features/upcoming/Countdown';
import { episodeAired, formatRelease } from '@/features/upcoming/release';
import { useI18n } from '@/i18n/i18n';
import type { WatchProgress } from '@/lib/database.types';
import { useSeason } from '@/lib/tmdb/hooks';
import { tmdbImage } from '@/lib/tmdb/images';
import type { Episode, SeasonSummary } from '@/lib/tmdb/types';
import { EPISODES_PER_PAGE, findEpisodes, pageOf } from './episodeList';
import { formatRuntime } from './pick';
import { SeasonPicker } from './SeasonPicker';
import { inOrder } from './seasonNames';

const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(15.5rem,1fr))] gap-x-5 gap-y-8';

type Props = {
  tvId: number;
  seasons: SeasonSummary[];
  /** A scene from the series, for the episodes without a picture of their own. */
  picture?: string | null;
  /** Present when an addon can stream this series. */
  onPlay?: (ep: EpisodeRef, startAt: number) => void;
  progress?: WatchProgress;
};

/** The episodes of a series on a computer: big pictures, opened where the viewer stopped. */
export function EpisodeBrowser({ tvId, seasons, picture, onPlay, progress }: Props) {
  const { t, lang } = useI18n();
  const ordered = inOrder(seasons);
  const [picked, setPicked] = useState<number | null>(null);
  const [page, setPage] = useState<number | null>(null);
  const [text, setText] = useState('');
  // Until something is chosen: the season being watched, or the first.
  const selected =
    picked ??
    progress?.season ??
    ordered.find((s) => s.season_number > 0)?.season_number ??
    ordered[0]?.season_number ??
    null;
  const watched = useWatched(tvId, 'tv');
  const { data, isPending, isError } = useSeason(tvId, selected);
  if (!ordered.length) return null;

  const episodes = data?.episodes ?? [];
  const summary = ordered.find((s) => s.season_number === selected);
  const seenCount = episodes.filter((e) =>
    watched.isSeen(e.season_number, e.episode_number),
  ).length;

  const pages = Math.ceil(episodes.length / EPISODES_PER_PAGE);
  const here = progress?.season === selected ? progress?.episode : null;
  const shownPage = Math.min(page ?? pageOf(episodes, here), Math.max(pages - 1, 0));
  const searching = text.trim() !== '';
  const visible = searching
    ? findEpisodes(episodes, text)
    : episodes.slice(shownPage * EPISODES_PER_PAGE, (shownPage + 1) * EPISODES_PER_PAGE);
  const today = new Date().toISOString().slice(0, 10);
  const nextId = episodes.find((e) => e.air_date && e.air_date > today)?.id;

  return (
    <section className="flex flex-col gap-6" aria-label={t('details.episodes')}>
      <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-4">
        <SeasonPicker
          seasons={ordered}
          selected={selected}
          onPick={(n) => {
            setPicked(n);
            setPage(null);
            setText('');
          }}
        />
        <div className="flex shrink-0 items-center gap-5">
          {episodes.length > 0 && (
            <p className="text-muted flex items-center gap-3 text-sm tabular-nums">
              <span aria-hidden className="h-1 w-20 overflow-hidden rounded-full bg-white/10">
                <span
                  className="bg-accent block h-full rounded-full transition-[width] duration-500"
                  style={{ width: `${(seenCount / episodes.length) * 100}%` }}
                />
              </span>
              {t('details.seenOf', { n: seenCount, total: episodes.length })}
            </p>
          )}
          {episodes.length > 12 && (
            <label className="flex h-10 items-center gap-2 rounded-full bg-white/[0.06] px-4 transition-colors focus-within:bg-white/10 hover:bg-white/10">
              <NavIcon name="search" className="text-muted size-4 shrink-0" />
              <input
                type="search"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={t('details.findEpisode')}
                aria-label={t('details.findEpisode')}
                maxLength={60}
                className="placeholder:text-muted w-40 bg-transparent text-sm focus:outline-none"
              />
            </label>
          )}
        </div>
      </div>

      {summary?.overview && !searching && (
        <p className="text-muted line-clamp-2 max-w-3xl text-sm leading-relaxed">
          {summary.overview}
        </p>
      )}

      {pages > 1 && !searching && (
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={t('details.episodes')}>
          {Array.from({ length: pages }, (_, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={i === shownPage}
              onClick={() => setPage(i)}
              className={`h-8 rounded-full px-3.5 text-xs font-semibold tabular-nums transition-colors ${
                i === shownPage
                  ? 'bg-white/20 text-white'
                  : 'text-muted hover:bg-white/10 hover:text-white'
              }`}
            >
              {i * EPISODES_PER_PAGE + 1}–{Math.min((i + 1) * EPISODES_PER_PAGE, episodes.length)}
            </button>
          ))}
        </div>
      )}

      {isPending ? (
        <ul className={GRID} aria-hidden>
          {Array.from({ length: 8 }, (_, i) => (
            <li key={i} className="flex animate-pulse flex-col gap-3">
              <div className="aspect-video rounded-xl bg-white/[0.06]" />
              <div className="h-4 w-2/3 rounded bg-white/[0.06]" />
              <div className="h-3 w-1/3 rounded bg-white/[0.06]" />
            </li>
          ))}
        </ul>
      ) : isError ? (
        <Alert tone="error">{t('error.generic')}</Alert>
      ) : visible.length === 0 ? (
        <p className="text-muted py-8 text-sm">{t('details.noEpisodeFound')}</p>
      ) : (
        <ol
          key={`${selected}-${searching ? 'found' : shownPage}`}
          className={`${GRID} animate-[cp-appear_.35s_ease-out]`}
        >
          {visible.map((ep) => {
            const current = here === ep.episode_number;
            const seen = watched.isSeen(ep.season_number, ep.episode_number);
            return (
              <EpisodeCard
                key={ep.id}
                ep={ep}
                picture={picture}
                aired={episodeAired(episodes, ep.episode_number)}
                isNext={ep.id === nextId}
                current={current}
                progress={current ? progress : undefined}
                seen={seen}
                onSeen={() => watched.setSeen(!seen, ep.season_number, ep.episode_number)}
                onPlay={onPlay}
                dateOf={(d) => formatRelease(d, lang)}
              />
            );
          })}
        </ol>
      )}
    </section>
  );
}

function EpisodeCard({
  ep,
  picture,
  aired,
  isNext,
  current,
  progress,
  seen,
  onSeen,
  onPlay,
  dateOf,
}: {
  ep: Episode;
  picture?: string | null;
  aired: boolean;
  /** The next one to come out: it gets the countdown. */
  isNext: boolean;
  /** Where the viewer is in the series. */
  current: boolean;
  progress?: WatchProgress;
  seen: boolean;
  onSeen: () => void;
  onPlay?: Props['onPlay'];
  dateOf: (date: string) => string;
}) {
  const { t } = useI18n();
  const still = tmdbImage(ep.still_path, 'w500');
  const scene = tmdbImage(picture, 'w300');
  const noStill = (
    <span className="absolute inset-0 grid place-items-center">
      {scene && (
        <img
          src={scene}
          alt=""
          className="absolute inset-0 size-full object-cover opacity-30 blur-[2px]"
        />
      )}
      <span className="text-text/80 relative text-5xl font-semibold">{ep.episode_number}</span>
    </span>
  );
  const playable = Boolean(onPlay) && aired;
  const resume =
    progress && canResume(progress.position_seconds, progress.duration_seconds) ? progress : null;

  return (
    <li className="group relative flex flex-col gap-3">
      <button
        type="button"
        disabled={!playable}
        onClick={() =>
          onPlay?.(
            { season: ep.season_number, episode: ep.episode_number },
            resume?.position_seconds ?? 0,
          )
        }
        aria-label={`${t('play.watch')} ${ep.episode_number}. ${ep.name}`}
        className={`bg-surface-2 relative aspect-video w-full overflow-hidden rounded-2xl ring-1 transition-shadow duration-300 disabled:cursor-default ${
          current ? 'ring-accent ring-2' : 'ring-white/5 group-hover:ring-white/25'
        }`}
      >
        {still ? (
          <LoadingImage
            src={still}
            alt=""
            loading="lazy"
            fallback={noStill}
            className={`size-full object-cover duration-700 ease-[cubic-bezier(.22,1,.36,1)] ${
              playable ? 'group-hover:scale-105' : ''
            } ${seen || !aired ? 'opacity-45 group-hover:opacity-80' : ''}`}
          />
        ) : (
          noStill
        )}
        <span className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
        {current && (
          <span className="bg-accent text-bg absolute top-2.5 left-2.5 rounded-full px-2.5 py-1 text-[11px] font-bold">
            {t(resume ? 'play.continue' : 'details.upNext')}
          </span>
        )}
        {!aired && (
          <span className="absolute inset-0 grid place-items-center">
            <Icon name="lock" className="size-7 text-white/70" />
          </span>
        )}
        {playable && (
          <span className="absolute inset-0 grid place-items-center">
            <span className="grid size-12 scale-90 place-items-center rounded-full bg-white text-black opacity-0 shadow-xl transition-[opacity,scale] duration-400 ease-[cubic-bezier(.22,1,.36,1)] group-focus-within:scale-100 group-focus-within:opacity-100 group-hover:scale-100 group-hover:opacity-100">
              <Icon name="play" className="size-6" />
            </span>
          </span>
        )}
        {ep.runtime ? (
          <span className="absolute right-2.5 bottom-2.5 text-xs font-semibold text-white/85 tabular-nums drop-shadow">
            {formatRuntime(ep.runtime)}
          </span>
        ) : null}
        {resume && (
          <span className="absolute inset-x-0 bottom-0 h-1 bg-white/25">
            <span
              className="bg-accent block h-full"
              style={{ width: `${(resume.position_seconds / resume.duration_seconds) * 100}%` }}
            />
          </span>
        )}
      </button>

      {aired && (
        <button
          type="button"
          aria-pressed={seen}
          onClick={onSeen}
          aria-label={`${t(seen ? 'watched.unmark' : 'watched.mark')}: ${ep.name}`}
          title={t(seen ? 'watched.unmark' : 'watched.mark')}
          className={`absolute top-2.5 right-2.5 grid size-8 place-items-center rounded-full transition-[opacity,background-color,scale] duration-200 hover:scale-110 focus-visible:opacity-100 active:scale-95 ${
            seen
              ? 'bg-accent text-bg'
              : 'phone:opacity-100 bg-black/65 text-white opacity-0 group-hover:opacity-100 hover:bg-black/90'
          }`}
        >
          <Icon name="check" className="size-4.5" />
        </button>
      )}

      <div className="min-w-0">
        <p className="flex gap-2 leading-snug font-semibold">
          <span className="text-muted tabular-nums">{ep.episode_number}</span>
          <span className="line-clamp-1">{ep.name}</span>
        </p>
        {!aired && ep.air_date ? (
          <p className={`mt-1 text-sm ${isNext ? 'text-accent font-semibold' : 'text-muted'}`}>
            {isNext ? (
              <>
                {t('details.releasesIn')} <Countdown date={ep.air_date} />
              </>
            ) : (
              t('details.locked', { date: dateOf(ep.air_date) })
            )}
          </p>
        ) : (
          ep.overview && (
            <p
              className="text-muted mt-1 line-clamp-2 text-[13px] leading-relaxed"
              title={ep.overview}
            >
              {ep.overview}
            </p>
          )
        )}
      </div>
    </li>
  );
}
