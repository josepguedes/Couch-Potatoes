import { useMemo } from 'react';
import { useTmdb } from '@/lib/tmdb/hooks';
import { tmdbImage } from '@/lib/tmdb/images';
import type { MediaSummary, Paged } from '@/lib/tmdb/types';
import { pickRelatedImage, titleCandidates } from './relatedImage';
import type { NewsItem } from './useNews';

const DAY = 24 * 60 * 60 * 1000;

/**
 * The picture for a story: its own, or else one for the title or person it is about (found
 * in TMDB), or null (the page then shows a generated cover).
 */
export function useStoryImage(item: Pick<NewsItem, 'title' | 'image'> | undefined): {
  src: string | null;
  related: boolean;
} {
  const query = useMemo(
    () => (item && !item.image ? (titleCandidates(item.title)[0] ?? null) : null),
    [item],
  );
  // Further candidates are tried only when the first finds nothing that is in the headline.
  const first = useTmdb<Paged<MediaSummary>>(
    query ? 'search/multi' : null,
    { query: query ?? '' },
    DAY,
  );
  const second = useMemo(
    () => (item && !item.image ? (titleCandidates(item.title)[1] ?? null) : null),
    [item],
  );
  const firstMatch = first.data && item ? pickRelatedImage(first.data.results, item.title) : null;
  const next = useTmdb<Paged<MediaSummary>>(
    second && first.data && !firstMatch ? 'search/multi' : null,
    { query: second ?? '' },
    DAY,
  );
  if (item?.image) return { src: item.image, related: false };
  const match =
    firstMatch ?? (next.data && item ? pickRelatedImage(next.data.results, item.title) : null);
  if (!match) return { src: null, related: false };
  const size = match.kind === 'backdrop' ? 'w780' : match.kind === 'profile' ? 'h632' : 'w500';
  return { src: tmdbImage(match.path, size) ?? null, related: true };
}
