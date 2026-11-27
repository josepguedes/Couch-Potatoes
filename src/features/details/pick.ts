import type { MovieDetails, RegionProviders, TvDetails, Video } from '@/lib/tmdb/types';

/** Best YouTube trailer: official trailer in the UI language, then any trailer, then a teaser. */
export function pickTrailer(videos: Video[] | undefined, lang: string): Video | undefined {
  const yt = (videos ?? []).filter((v) => v.site === 'YouTube');
  const score = (v: Video) =>
    (v.type === 'Trailer' ? 100 : v.type === 'Teaser' ? 50 : 0) +
    (v.iso_639_1 === lang ? 20 : 0) +
    (v.official ? 10 : 0);
  return yt
    .filter((v) => v.type === 'Trailer' || v.type === 'Teaser')
    .sort((a, b) => score(b) - score(a))[0];
}

export function certification(details: MovieDetails | TvDetails, region: string): string | null {
  if ('release_dates' in details && details.release_dates) {
    const entry = details.release_dates.results.find((r) => r.iso_3166_1 === region);
    return entry?.release_dates.find((d) => d.certification)?.certification ?? null;
  }
  if ('content_ratings' in details && details.content_ratings) {
    return details.content_ratings.results.find((r) => r.iso_3166_1 === region)?.rating || null;
  }
  return null;
}

export function providersFor(
  details: MovieDetails | TvDetails,
  region: string,
): RegionProviders | undefined {
  return details['watch/providers']?.results?.[region];
}

export function formatRuntime(minutes: number | null | undefined): string | null {
  if (!minutes) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h ${m.toString().padStart(2, '0')}m` : `${m}m`;
}
