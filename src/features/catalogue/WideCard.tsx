import { Link } from 'react-router-dom';
import { LoadingImage } from '@/components/ui/LoadingImage';
import { formatRelease } from '@/features/upcoming/release';
import { useI18n } from '@/i18n/i18n';
import { usePrefetchTitle } from '@/lib/tmdb/hooks';
import { tmdbImage } from '@/lib/tmdb/images';
import { dateOf, detailsPath, kindOf, titleOf, type MediaKind } from '@/lib/tmdb/types';
import type { MediaSummary } from '@/lib/tmdb/types';

export const WIDE_ITEM = 'w-64 shrink-0 snap-start lg:w-72';

/** A title still to come: a scene from it, its name and the day. */
export function WideCard({ item, kind }: { item: MediaSummary; kind: MediaKind }) {
  const { lang } = useI18n();
  const k = kindOf(item, kind);
  const image = tmdbImage(item.backdrop_path, 'w780');
  const prefetch = usePrefetchTitle(k, item.id, item.backdrop_path);
  const date = dateOf(item);
  return (
    <Link
      to={detailsPath(k, item.id)}
      title={titleOf(item)}
      className="group block rounded-2xl"
      {...prefetch}
    >
      <div className="cp-card relative aspect-video">
        {image && (
          <LoadingImage
            src={image}
            alt=""
            loading="lazy"
            decoding="async"
            className="size-full object-cover duration-700 ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-105"
          />
        )}
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-4">
        <p className="line-clamp-1 font-semibold">{titleOf(item)}</p>
        {date && (
          <p className="text-muted shrink-0 text-sm tabular-nums">{formatRelease(date, lang)}</p>
        )}
      </div>
    </Link>
  );
}
