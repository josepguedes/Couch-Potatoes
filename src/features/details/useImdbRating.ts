import { useQuery } from '@tanstack/react-query';

export type ImdbRating = { rating: number | null; votes: number | null };

export function useImdbRatingQuery(imdbId: string | null | undefined) {
  return useQuery({
    queryKey: ['imdb-rating', imdbId],
    enabled: Boolean(imdbId),
    staleTime: 24 * 60 * 60 * 1000,
    retry: false,
    queryFn: async ({ signal }): Promise<ImdbRating> => {
      const res = await fetch(`/api/imdb-rating?id=${imdbId}`, { signal });
      if (!res.ok) return { rating: null, votes: null };
      return (await res.json()) as ImdbRating;
    },
  });
}

/** The IMDb score for a title (null while loading, or when it isn't available / configured). */
export function useImdbRating(imdbId: string | null | undefined) {
  return useImdbRatingQuery(imdbId).data;
}
