import type { MediaKind } from '@/lib/tmdb/types';
import { PcFilters } from './PcFilters';

export type FilterBarProps = {
  kind: MediaKind;
  showSort?: boolean;
  /** Genre ids to hide (e.g. Animation on the anime page, where it's implied). */
  hideGenres?: number[];
};

/** Genre / year / rating / sort, stored in the URL so back/forward and sharing work. */
export function FilterBar(props: FilterBarProps) {
  return <PcFilters {...props} />;
}
