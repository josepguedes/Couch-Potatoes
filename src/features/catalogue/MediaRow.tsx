import { useRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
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
  /** "See all" goes here. */
  href?: string;
  /** h2 for a row on its own, h3 inside a titled section. */
  headingLevel?: 2 | 3;
};

export const ROW_ITEM =
  'w-36 shrink-0 snap-start phone:max-sm:w-28 sm:w-40 lg:w-44 min-[1800px]:w-60';
const ITEM = ROW_ITEM;

/** TMDB titles in a horizontal row. */
export function MediaRow({
  title,
  items,
  kind,
  loading,
  error,
  dateBadge,
  href,
  headingLevel,
}: Props) {
  if (error) return null; // a failing row shouldn't break the page
  if (!loading && (!items || items.length === 0)) return null;

  return (
    <ScrollRow title={title} href={href} headingLevel={headingLevel}>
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
  href,
  headingLevel = 2,
  children,
}: {
  title: string;
  subtitle?: string;
  href?: string;
  headingLevel?: 2 | 3;
  children: ReactNode;
}) {
  const Heading = headingLevel === 3 ? 'h3' : 'h2';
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
        <Heading className="flex items-center gap-2.5 text-lg font-bold tracking-tight sm:text-xl">
          <span aria-hidden className="bg-accent h-5 w-1 rounded-full" />
          {title}
          {subtitle && <span className="text-muted ml-2 text-sm font-normal">{subtitle}</span>}
        </Heading>
        <div className="flex items-center gap-3">
          {href && (
            <Link
              to={href}
              className="text-muted hover:text-accent text-sm font-medium transition-colors"
            >
              {t('home.seeAll')} ›
            </Link>
          )}
          <div className="hidden gap-1 md:flex">
            {([-1, 1] as const).map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => scroll(dir)}
                aria-label={t(dir < 0 ? 'common.previous' : 'common.next')}
                className="text-muted hover:bg-accent hover:text-bg grid size-9 place-items-center rounded-full bg-white/10 transition-colors"
              >
                {dir < 0 ? '‹' : '›'}
              </button>
            ))}
          </div>
        </div>
      </div>
      <ul
        ref={scroller}
        className="phone:snap-none phone:gap-2.5 phone:pt-3 -mx-4 -my-3 flex snap-x snap-mandatory scroll-px-4 [scrollbar-width:none] gap-3 overflow-x-auto px-4 pt-4 pb-4 lg:-mx-8 lg:scroll-px-8 lg:px-8 [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </ul>
    </section>
  );
}
