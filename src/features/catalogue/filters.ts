import type { Params } from '@/lib/tmdb/client';
import type { MediaKind, MediaSummary } from '@/lib/tmdb/types';

export type Filters = {
  genre: number | null;
  year: number | null;
  rating: number | null; // minimum vote average
  sort: SortKey;
};

export const SORTS = ['popularity', 'rating', 'newest'] as const;
export type SortKey = (typeof SORTS)[number];
export const RATINGS = [5, 6, 7, 8] as const;

const CURRENT_YEAR = new Date().getFullYear();
export const YEARS = Array.from(
  { length: CURRENT_YEAR + 2 - 1950 },
  (_, i) => CURRENT_YEAR + 1 - i,
);

function int(value: string | null, min: number, max: number): number | null {
  if (!value) return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

export function readFilters(params: URLSearchParams): Filters {
  const sort = params.get('sort');
  return {
    genre: int(params.get('genre'), 1, 1_000_000),
    year: int(params.get('year'), 1900, CURRENT_YEAR + 5),
    rating: int(params.get('rating'), 1, 9),
    sort: (SORTS as readonly string[]).includes(sort ?? '') ? (sort as SortKey) : 'popularity',
  };
}

export function writeFilters(params: URLSearchParams, patch: Partial<Filters>): URLSearchParams {
  const next = new URLSearchParams(params);
  for (const [key, value] of Object.entries(patch)) {
    if (value === null || value === undefined || (key === 'sort' && value === 'popularity')) {
      next.delete(key);
    } else {
      next.set(key, String(value));
    }
  }
  return next;
}

/** TMDB /discover params for the chosen filters. */
export function discoverParams(kind: MediaKind, f: Filters): Params {
  const date = kind === 'movie' ? 'primary_release_date' : 'first_air_date';
  return {
    with_genres: f.genre ?? undefined,
    [kind === 'movie' ? 'primary_release_year' : 'first_air_date_year']: f.year ?? undefined,
    'vote_average.gte': f.rating ?? undefined,
    // Without a vote floor, "top rated" is full of titles with 1–2 votes.
    // The newest of all are full of things nobody has seen, without even a poster.
    'vote_count.gte': f.rating || f.sort === 'rating' ? 150 : f.sort === 'newest' ? 3 : undefined,
    sort_by:
      f.sort === 'rating'
        ? 'vote_average.desc'
        : f.sort === 'newest'
          ? `${date}.desc`
          : 'popularity.desc',
    // "Newest" shouldn't list things that haven't come out yet.
    [`${date}.lte`]: f.sort === 'newest' ? new Date().toISOString().slice(0, 10) : undefined,
  };
}

/** Search results can't be filtered server-side by genre/rating, so filter locally. */
export function matchesFilters(item: MediaSummary, f: Filters): boolean {
  if (f.genre && !item.genre_ids?.includes(f.genre)) return false;
  if (f.rating && item.vote_average < f.rating) return false;
  if (f.year) {
    const y = Number((item.release_date || item.first_air_date || '').slice(0, 4));
    if (y !== f.year) return false;
  }
  return true;
}
