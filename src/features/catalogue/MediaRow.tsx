import { useRef, type ReactNode } from 'react';
import { useI18n } from '@/i18n/i18n';
import type { MediaKind, MediaSummary } from '@/lib/tmdb/types';
import { PosterCard, PosterSkeleton } from './PosterCard';

type Props = {
  title: string;
  items: MediaSummary[] | undefined;
  kind: MediaKind;
  loading?: boolean;
  error?: boolean;
  dateBadge?: boolean;
};

export const ROW_ITEM = 'w-36 shrink-0 snap-start sm:w-40 lg:w-44 min-[1800px]:w-60';
const ITEM = ROW_ITEM;

/** TMDB titles in a horizontal row. */
export function MediaRow({ title, items, kind, loading, error, dateBadge }: Props) {
  if (error) return null; // a failing row shouldn't break the page
  if (!loading && (!items || items.length === 0)) return null;

  return (
    <ScrollRow title={title}>
      {loading || !items
        ? Array.from({ length: 8 }, (_, i) => (
            <li key={i} className={ITEM}>
              <PosterSkeleton />
            </li>
          ))
        : items.map((item, i) => (
            <li key={`${item.media_type ?? kind}-${item.id}`} className={ITEM}>
              <PosterCard item={item} kind={kind} eager={i < 6} dateBadge={dateBadge} />
            </li>
          ))}
    </ScrollRow>
  );
}

/** Horizontal, swipeable row with arrow buttons on larger screens. Children are <li>s. */
export function ScrollRow({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const scroller = useRef<HTMLUListElement>(null);
  const scroll = (dir: 1 | -1) =>
    scroller.current?.scrollBy({
      left: dir * scroller.current.clientWidth * 0.85,
      behavior: 'smooth',
    });

  return (
    <section className="flex flex-col gap-3" aria-label={title}>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold sm:text-xl">
          {title}
          {subtitle && <span className="text-muted ml-2 text-sm font-normal">{subtitle}</span>}
        </h2>
        <div className="hidden gap-1 md:flex">
          {([-1, 1] as const).map((dir) => (
            <button
              key={dir}
              type="button"
              onClick={() => scroll(dir)}
              aria-label={t(dir < 0 ? 'common.previous' : 'common.next')}
              className="border-border text-muted hover:border-accent hover:text-text grid size-9 place-items-center rounded-full border"
            >
              {dir < 0 ? '‹' : '›'}
            </button>
          ))}
        </div>
      </div>
      <ul
        ref={scroller}
        className="-mx-4 flex snap-x snap-mandatory scroll-px-4 [scrollbar-width:none] gap-3 overflow-x-auto px-4 pb-2 lg:-mx-8 lg:scroll-px-8 lg:px-8 [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </ul>
    </section>
  );
}
