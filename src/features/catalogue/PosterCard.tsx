import { Link } from 'react-router-dom';
import { LoadingImage } from '@/components/ui/LoadingImage';
import { MiniPotato } from '@/components/ui/LogoLoader';
import { useInWatchlist, useToggleWatchlist } from '@/features/library/hooks';
import { Countdown } from '@/features/upcoming/Countdown';
import { formatRelease, isUnreleased } from '@/features/upcoming/release';
import { useI18n } from '@/i18n/i18n';
import { onPhone } from '@/lib/phone';
import { usePrefetchTitle } from '@/lib/tmdb/hooks';
import { POSTER_SIZES, posterSrcSet, tmdbImage } from '@/lib/tmdb/images';
import {
  dateOf,
  detailsPath,
  kindOf,
  titleOf,
  yearOf,
  type MediaKind,
  type MediaSummary,
} from '@/lib/tmdb/types';

export function Rating({ value }: { value: number }) {
  if (!value) return null;
  return (
    <span className="text-accent inline-flex items-center gap-0.5 rounded bg-black/70 px-1.5 py-0.5 text-xs font-semibold tabular-nums">
      ★ {value.toFixed(1)}
    </span>
  );
}

type Props = {
  item: MediaSummary;
  kind: MediaKind;
  className?: string;
  eager?: boolean;
  /** Show the release date on the poster when it's still to come. */
  dateBadge?: boolean;
};

export function PosterCard({ item, kind, className = '', eager = false, dateBadge }: Props) {
  const { t, lang } = useI18n();
  const date = dateOf(item);
  const upcoming = dateBadge && isUnreleased(date);
  const title = titleOf(item);
  const k = kindOf(item, kind);
  const src = tmdbImage(item.poster_path, 'w342');
  const saved = useInWatchlist(item.id, k);
  const toggle = useToggleWatchlist();
  const prefetch = usePrefetchTitle(k, item.id, item.backdrop_path);

  return (
    <div className={`group relative ${className}`}>
      <Link
        to={detailsPath(k, item.id)}
        className="app:rounded-2xl block rounded-xl focus-visible:outline-offset-4"
        title={title}
        {...prefetch}
      >
        <div className="bg-surface-2 group-hover:ring-accent/40 phone:transform-none phone:rounded-xl app:rounded-xl app:shadow-none app:duration-300 app:ease-[cubic-bezier(.22,1,.36,1)] pc:group-hover:translate-y-0 pc:group-hover:ring-2 pc:group-hover:ring-white/80 app:rounded-2xl app:duration-500 app:group-hover:-translate-y-1.5 app:group-hover:scale-[1.025] app:group-hover:ring-1 app:group-hover:ring-text/50 app:group-hover:shadow-2xl relative aspect-[2/3] overflow-hidden rounded-2xl shadow-lg ring-1 shadow-black/40 ring-white/5 transition-[translate,scale,box-shadow] duration-300 group-hover:-translate-y-1 group-hover:scale-[1.04] group-hover:shadow-2xl group-hover:shadow-black/70 group-focus-visible:scale-[1.05]">
          {src ? (
            <LoadingImage
              src={src}
              srcSet={posterSrcSet(item.poster_path)}
              sizes={POSTER_SIZES}
              alt=""
              loading={eager ? 'eager' : 'lazy'}
              decoding="async"
              fallback={<NoPoster title={title} scene={item.backdrop_path} />}
              className="size-full object-cover"
            />
          ) : (
            <NoPoster title={title} scene={item.backdrop_path} />
          )}
          <div className="phone:top-1.5 phone:left-1.5 pc:hidden absolute top-2 left-2">
            <Rating value={item.vote_average} />
          </div>
          {onPhone && upcoming && (
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent px-2 pt-6 pb-2 transition-opacity duration-200 group-hover:opacity-0 group-focus-visible:opacity-0">
              <span className="bg-accent text-bg inline-block rounded px-1.5 py-0.5 text-[11px] font-bold uppercase">
                {t('comingSoon.releases', { date: formatRelease(date, lang) })}
              </span>
              <span className="mt-1 block text-[11px] font-semibold text-white">
                ⏳ <Countdown date={date} compact />
              </span>
            </div>
          )}
        </div>
        <p className="text-text phone:mt-1.5 phone:text-[13px] app:mt-3 app:font-semibold mt-2 line-clamp-1 text-sm font-medium">
          {title}
        </p>
        <p className="text-muted text-xs">
          {!onPhone && upcoming ? (
            <>
              {formatRelease(date, lang)} · <Countdown date={date} compact />
            </>
          ) : (
            yearOf(item) || ' '
          )}
          {!onPhone && !upcoming && item.vote_average > 0 && (
            <span className="tabular-nums"> · ★ {item.vote_average.toFixed(1)}</span>
          )}
        </p>
      </Link>
      {/* Save for later, without opening the title. Always visible once saved, on touch too. */}
      <button
        type="button"
        aria-pressed={saved}
        aria-label={t(saved ? 'library.remove' : 'watchlist.add')}
        title={t(saved ? 'library.remove' : 'watchlist.add')}
        onClick={() => toggle.mutate({ tmdbId: item.id, mediaType: k, add: !saved })}
        className={`phone:top-1.5 phone:right-1.5 phone:size-7 app:duration-500 app:ease-[cubic-bezier(.22,1,.36,1)] app:group-hover:-translate-y-1.5 app:backdrop-blur-none absolute top-2 right-2 z-10 grid size-8 place-items-center rounded-full backdrop-blur transition-[opacity,background-color,translate,scale] hover:scale-110 focus-visible:opacity-100 active:scale-95 ${
          saved
            ? 'bg-accent text-bg'
            : 'phone:hidden bg-black/65 text-white hover:bg-black/85 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100'
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          className="size-4"
          fill={saved ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        >
          <path d="M6 3h12v18l-6-4-6 4z" />
        </svg>
      </button>
    </div>
  );
}

/** A title without a poster: a scene from it, if there is one, and its name. */
function NoPoster({ title, scene }: { title: string; scene: string | null }) {
  const src = tmdbImage(scene, 'w780');
  return (
    <div className="from-surface-2 to-surface absolute inset-0 flex items-end bg-gradient-to-b">
      {src && (
        <LoadingImage
          src={src}
          alt=""
          loading="lazy"
          className="absolute inset-0 size-full object-cover"
        />
      )}
      <span className="relative w-full bg-gradient-to-t from-black/85 to-transparent p-3 pt-12 text-base leading-tight font-semibold text-balance text-white">
        {title}
      </span>
    </div>
  );
}

export function PosterSkeleton({ className = '' }: { className?: string }) {
  return (
    <div className={`pc:animate-pulse ${className}`} aria-hidden>
      <div className="bg-surface-2 app:rounded-2xl grid aspect-[2/3] place-items-center rounded-xl">
        {onPhone && <MiniPotato className="size-10" />}
      </div>
      <div className="bg-surface-2 mt-2 h-4 w-3/4 rounded" />
      <div className="bg-surface-2 mt-1 h-3 w-1/3 rounded" />
    </div>
  );
}
