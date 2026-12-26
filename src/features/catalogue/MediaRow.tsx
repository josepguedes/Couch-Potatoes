import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '@/features/player/icons';
import { useI18n } from '@/i18n/i18n';
import { onPhone } from '@/lib/phone';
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
  /** Next to the title: a switch between lists. */
  aside?: ReactNode;
};

export const ROW_ITEM =
  'w-36 shrink-0 snap-start phone:max-sm:w-28 sm:w-40 lg:w-44 app:lg:w-41 min-[1800px]:w-60';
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
  aside,
}: Props) {
  if (error && !aside) return null; // a failing row shouldn't break the page
  if (!loading && !aside && (!items || items.length === 0)) return null;

  return (
    <ScrollRow title={title} href={href} headingLevel={headingLevel} aside={aside}>
      {!loading && !items?.length ? (
        <EmptyRow />
      ) : loading || !items ? (
        Array.from({ length: 8 }, (_, i) => (
          <li key={i} className={ITEM}>
            <PosterSkeleton />
          </li>
        ))
      ) : (
        items.map((item, i) => (
          <li key={`${item.media_type ?? kind}-${item.id}`} className={ITEM}>
            <PosterCard item={item} kind={kind} eager={i < 6} dateBadge={dateBadge} />
          </li>
        ))
      )}
    </ScrollRow>
  );
}

/** A list with nothing in it, in a row that has others to switch to. */
export function EmptyRow() {
  const { t } = useI18n();
  return <li className="text-muted py-8 text-sm">{t('catalogue.emptyRow')}</li>;
}

/** Horizontal, swipeable row with arrow buttons on larger screens. Children are <li>s. */
export function ScrollRow({
  title,
  subtitle,
  href,
  headingLevel = 2,
  aside,
  children,
}: {
  title: string;
  subtitle?: string;
  href?: string;
  headingLevel?: 2 | 3;
  aside?: ReactNode;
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

  // Which way there is more to see: only that arrow shows.
  const [more, setMore] = useState({ left: false, right: false });
  useEffect(() => {
    const el = scroller.current;
    if (!el || onPhone) return;
    const look = () => {
      const left = el.scrollLeft > 8;
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 8;
      setMore((m) => (m.left === left && m.right === right ? m : { left, right }));
    };
    look();
    el.addEventListener('scroll', look, { passive: true });
    const watch = new ResizeObserver(look);
    watch.observe(el);
    for (const li of el.children) watch.observe(li);
    return () => {
      el.removeEventListener('scroll', look);
      watch.disconnect();
    };
  }, [children]);

  return (
    <section
      className="group/row cp-row app:gap-5 app:-mx-4 app:px-4 pc:lg:-mx-10 pc:lg:px-10 flex flex-col gap-3"
      aria-label={title}
    >
      <div className="phone:max-sm:flex-wrap phone:max-sm:gap-y-2.5 flex items-center justify-between">
        <Heading className="app:text-2xl app:font-semibold app:tracking-[-0.02em] flex items-center gap-2.5 text-lg font-bold tracking-tight sm:text-xl">
          <span aria-hidden className="bg-accent app:hidden h-5 w-1 rounded-full" />
          {title}
          {subtitle && <span className="text-muted ml-2 text-sm font-normal">{subtitle}</span>}
        </Heading>
        {aside && (
          <div className="phone:max-sm:order-last phone:max-sm:ml-0 phone:max-sm:w-full mr-auto ml-5 flex">
            {aside}
          </div>
        )}
        <div className="flex items-center gap-3">
          {href && (
            <Link
              to={href}
              className="text-muted hover:text-accent app:hover:text-text app:font-semibold text-sm font-medium transition-colors"
            >
              {t('home.seeAll')} ›
            </Link>
          )}
          <div className="pc:hidden hidden gap-1 md:flex">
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
      <div className="pc:relative pc:block contents">
        <ul
          ref={scroller}
          className="phone:snap-none phone:gap-2.5 phone:pt-3 pc:gap-4 app:lg:gap-5 pc:lg:-mx-10 pc:lg:px-10 pc:lg:scroll-px-10 -mx-4 -my-3 flex snap-x snap-mandatory scroll-px-4 [scrollbar-width:none] gap-3 overflow-x-auto px-4 pt-4 pb-4 lg:-mx-8 lg:scroll-px-8 lg:px-8 [&::-webkit-scrollbar]:hidden"
        >
          {children}
        </ul>

        {!onPhone && (
          <>
            <EdgeArrow dir={-1} show={more.left} onClick={() => scroll(-1)} />
            <EdgeArrow dir={1} show={more.right} onClick={() => scroll(1)} />
          </>
        )}
      </div>
    </section>
  );
}

/** On a computer: over the end of a row, while the pointer is on it and there is more that way. */
function EdgeArrow({ dir, show, onClick }: { dir: 1 | -1; show: boolean; onClick: () => void }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t(dir < 0 ? 'common.previous' : 'common.next')}
      tabIndex={-1}
      className={`absolute top-0 bottom-14 z-20 hidden w-16 items-center transition-[opacity,visibility] duration-300 md:flex ${
        dir < 0
          ? '-left-4 justify-start pl-3 lg:-left-10 lg:pl-5'
          : '-right-4 justify-end pr-3 lg:-right-10 lg:pr-5'
      } ${show ? 'invisible opacity-0 group-hover/row:visible group-hover/row:opacity-100' : 'pointer-events-none invisible opacity-0'}`}
    >
      <span className="cp-glass grid size-12 place-items-center rounded-full text-white transition-transform duration-200 hover:scale-110 active:scale-95">
        <Icon name="chevron" className={`size-6 ${dir < 0 ? 'rotate-180' : ''}`} />
      </span>
    </button>
  );
}
