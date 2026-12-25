import { LoadingImage } from '@/components/ui/LoadingImage';
import { MiniPotato } from '@/components/ui/LogoLoader';
import { Link } from 'react-router-dom';
import { PosterCard, PosterSkeleton } from '@/features/catalogue/PosterCard';
import { ROW_ITEM, ScrollRow } from '@/features/catalogue/MediaRow';
import { Icon } from '@/features/player/icons';
import { usePlayTitle } from '@/features/player/usePlayTitle';
import { useI18n } from '@/i18n/i18n';
import type { WatchlistItem, WatchProgress } from '@/lib/database.types';
import { useMovie, useTmdb, useTv } from '@/lib/tmdb/hooks';
import { tmdbImage } from '@/lib/tmdb/images';
import {
  detailsPath,
  titleOf,
  type MediaSummary,
  type MovieDetails,
  type TvDetails,
} from '@/lib/tmdb/types';
import { useMyProgress, useRemoveProgress, useWatchlist } from './hooks';
import { canResume, episodeLabel } from './progress';

const WIDE_ITEM = 'w-64 shrink-0 snap-start sm:w-72 lg:w-80 app:lg:w-76 min-[1800px]:w-96';

// ─── Continue watching ────────────────────────────────────────────────────────

export function ContinueWatchingRow() {
  const { t } = useI18n();
  const { data } = useMyProgress();
  if (!data?.length) return null;
  return (
    <ScrollRow title={t('home.continueWatching')}>
      {data.map((p) => (
        <li key={`${p.media_type}-${p.tmdb_id}`} className={WIDE_ITEM}>
          {p.media_type === 'movie' ? (
            <MovieProgressCard progress={p} />
          ) : (
            <TvProgressCard progress={p} />
          )}
        </li>
      ))}
    </ScrollRow>
  );
}

function MovieProgressCard({ progress }: { progress: WatchProgress }) {
  const { data } = useMovie(progress.tmdb_id);
  return data ? <ProgressCard progress={progress} details={data} /> : <WideSkeleton />;
}

function TvProgressCard({ progress }: { progress: WatchProgress }) {
  const { data } = useTv(progress.tmdb_id);
  return data ? <ProgressCard progress={progress} details={data} /> : <WideSkeleton />;
}

function ProgressCard({
  progress,
  details,
}: {
  progress: WatchProgress;
  details: MovieDetails | TvDetails;
}) {
  const { t } = useI18n();
  const kind = progress.media_type;
  const { canPlay, target, resumeAt, start, warm } = usePlayTitle(details, kind, {
    prefetch: false,
  });
  const remove = useRemoveProgress();
  const title = titleOf(details);
  const resuming = canResume(progress.position_seconds, progress.duration_seconds);
  const pct = resuming
    ? Math.min(100, (progress.position_seconds / progress.duration_seconds) * 100)
    : 0;
  const minutesLeft = Math.max(
    1,
    Math.round((progress.duration_seconds - progress.position_seconds) / 60),
  );
  const img = tmdbImage(details.backdrop_path ?? details.poster_path, 'w780');

  const line = [
    target
      ? resuming
        ? episodeLabel(target)
        : t('home.nextUp', { ep: episodeLabel(target) })
      : null,
    resuming ? t('home.minutesLeft', { n: minutesLeft }) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="group relative">
      <button
        type="button"
        disabled={!canPlay}
        onClick={() => start(target, resumeAt)}
        onPointerEnter={warm}
        onFocus={warm}
        className="bg-surface-2 app:rounded-2xl app:shadow-none relative block aspect-video w-full overflow-hidden rounded-xl text-left shadow-lg shadow-black/30 disabled:cursor-default"
        aria-label={`${t('play.continue')}: ${title}`}
      >
        {img && (
          <LoadingImage
            src={img}
            alt=""
            loading="lazy"
            className="size-full object-cover duration-700 ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-105"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
        {canPlay && (
          <span className="phone:opacity-100 app:bg-white/20 app:backdrop-blur-xl app:size-14 absolute top-1/2 left-1/2 grid size-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/55 opacity-0 backdrop-blur transition-opacity group-hover:opacity-100">
            <Icon name="play" className="size-6 text-white" />
          </span>
        )}
        <div className="app:p-4 absolute inset-x-0 bottom-0 p-3">
          <p className="line-clamp-1 font-semibold text-white">{title}</p>
          {line && <p className="text-xs text-white/75">{line}</p>}
          {resuming && (
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/25">
              <div className="bg-accent h-full" style={{ width: `${pct}%` }} />
            </div>
          )}
        </div>
      </button>
      <div className="phone:opacity-100 absolute top-2 right-2 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
        <Link
          to={detailsPath(kind, details.id)}
          aria-label={t('home.moreInfo')}
          title={t('home.moreInfo')}
          className="grid size-8 place-items-center rounded-full bg-black/60 text-sm text-white hover:bg-black/80"
        >
          ⓘ
        </Link>
        <button
          type="button"
          onClick={() => remove.mutate({ tmdbId: details.id, mediaType: kind })}
          aria-label={t('home.removeFromContinue')}
          title={t('home.removeFromContinue')}
          className="grid size-8 place-items-center rounded-full bg-black/60 text-white hover:bg-black/80"
        >
          ✕
        </button>
      </div>
    </div>
  );
}

function WideSkeleton() {
  return (
    <div className="bg-surface-2 grid aspect-video w-full place-items-center rounded-xl">
      <MiniPotato className="size-10" />
    </div>
  );
}

// ─── My list ──────────────────────────────────────────────────────────────────

export function WatchlistRow() {
  const { t } = useI18n();
  const { data } = useWatchlist();
  if (!data?.length) return null;
  return (
    <ScrollRow title={t('home.myList')}>
      {data.map((w) => (
        <li key={`${w.media_type}-${w.tmdb_id}`} className={ROW_ITEM}>
          <WatchlistCard item={w} />
        </li>
      ))}
    </ScrollRow>
  );
}

export function WatchlistCard({ item }: { item: WatchlistItem }) {
  const { data } = useTmdb<MediaSummary>(`${item.media_type}/${item.tmdb_id}`, {}, 24 * 3600_000);
  return data ? (
    <PosterCard item={{ ...data, media_type: item.media_type }} kind={item.media_type} />
  ) : (
    <PosterSkeleton />
  );
}
