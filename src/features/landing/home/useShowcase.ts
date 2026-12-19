import { useTmdb } from '@/lib/tmdb/hooks';
import type { MediaSummary, Paged } from '@/lib/tmdb/types';

/** Trending titles that have both a poster and a backdrop, for the picture of the app. */
export function useShowcase() {
  const { data } = useTmdb<Paged<MediaSummary>>('trending/all/week');
  return (data?.results ?? []).filter((m) => m.poster_path && m.backdrop_path).slice(0, 8);
}
