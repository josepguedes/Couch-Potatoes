import type { ReactNode } from 'react';
import { useI18n } from '@/i18n/i18n';
import { kindOf, type MediaKind } from '@/lib/tmdb/types';
import { EmptyRow, ROW_ITEM, ScrollRow } from './MediaRow';
import { PosterCard, PosterSkeleton } from './PosterCard';
import { useTopTen } from './useTopTen';

/** Today's Top 10 of one kind (see useTopTen). */
export function TopTenRow({
  kind,
  title: given,
  aside,
}: {
  kind: MediaKind;
  title?: string;
  /** Next to the title: the switch between films and series. */
  aside?: ReactNode;
}) {
  const { t } = useI18n();
  const { list, working } = useTopTen(kind);
  const title = given ?? t(kind === 'movie' ? 'home.top10Movies' : 'home.top10Series');

  if (working) {
    // Still working it out: hold the place with the same shape.
    return (
      <ScrollRow title={title} subtitle={aside ? undefined : t('home.top10Hint')} aside={aside}>
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i} className={`${ROW_ITEM} app:lg:w-46!`}>
            <PosterSkeleton />
          </li>
        ))}
      </ScrollRow>
    );
  }
  if (list.length < 3 && !aside) return null;

  return (
    <ScrollRow title={title} subtitle={aside ? undefined : t('home.top10Hint')} aside={aside}>
      {list.length === 0 && <EmptyRow />}
      {list.map((item, i) => (
        <li
          key={`${kind}-${item.id}`}
          className="phone:max-sm:w-40 app:lg:w-72 relative flex w-52 shrink-0 snap-start items-end sm:w-60 lg:w-64"
        >
          <span aria-hidden className="cp-rank absolute bottom-10 left-0 select-none">
            {i + 1}
          </span>
          <div className="phone:max-sm:w-28 app:lg:w-46 relative z-10 ml-auto w-32 sm:w-36 lg:w-40">
            <PosterCard item={item} kind={kindOf(item, kind)} eager={i < 4} />
          </div>
        </li>
      ))}
    </ScrollRow>
  );
}
