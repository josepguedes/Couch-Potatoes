/**
 * The only TMDB endpoints the proxy forwards, with how long the CDN may cache each.
 * Anything else gets 404 — the proxy can't be used as an open relay for our token.
 */

const HOUR = 3600;
const DAY = 24 * HOUR;

type Route = { pattern: RegExp; ttl: number; params: readonly string[] };

const LIST = ['language', 'page', 'region'] as const;
const DISCOVER = [
  ...LIST,
  'sort_by',
  'with_genres',
  'without_genres',
  'with_keywords',
  'with_original_language',
  'primary_release_year',
  'first_air_date_year',
  'vote_average.gte',
  'vote_count.gte',
  'with_watch_providers',
  'watch_region',
  'with_watch_monetization_types',
  'primary_release_date.gte',
  'primary_release_date.lte',
  'first_air_date.gte',
  'first_air_date.lte',
] as const;
const DETAILS = [
  'language',
  'append_to_response',
  'include_image_language',
  'include_video_language',
] as const;

export const ROUTES: Route[] = [
  { pattern: /^trending\/(all|movie|tv)\/(day|week)$/, ttl: HOUR, params: LIST },
  { pattern: /^movie\/(now_playing|upcoming|popular|top_rated)$/, ttl: 3 * HOUR, params: LIST },
  { pattern: /^tv\/(airing_today|on_the_air|popular|top_rated)$/, ttl: 3 * HOUR, params: LIST },
  { pattern: /^discover\/(movie|tv)$/, ttl: 3 * HOUR, params: DISCOVER },
  {
    pattern: /^search\/(multi|movie|tv)$/,
    ttl: 6 * HOUR,
    params: [...LIST, 'query', 'year', 'primary_release_year', 'first_air_date_year'],
  },
  { pattern: /^genre\/(movie|tv)\/list$/, ttl: 7 * DAY, params: ['language'] },
  { pattern: /^(movie|tv)\/\d{1,9}$/, ttl: DAY, params: DETAILS },
  { pattern: /^tv\/\d{1,9}\/season\/\d{1,4}$/, ttl: DAY, params: ['language'] },
  { pattern: /^(movie|tv)\/\d{1,9}\/watch\/providers$/, ttl: 12 * HOUR, params: [] },
  {
    pattern: /^find\/(tt\d{1,10}|\d{1,10})$/,
    ttl: 7 * DAY,
    params: ['language', 'external_source'],
  },
];

/** Extra parts a details request may bundle into one call. */
export const APPEND_ALLOWED = new Set([
  'credits',
  'aggregate_credits',
  'videos',
  'watch/providers',
  'recommendations',
  'similar',
  'release_dates',
  'content_ratings',
  'external_ids',
  'images',
  'keywords',
]);

const VALUE = /^[\p{L}\p{N} .,:|_\-'!?&()/]{0,200}$/u;

export type Resolved = { path: string; search: URLSearchParams; ttl: number };

/** Validate an incoming path + query; returns what to forward, or null if not allowed. */
export function resolveTmdbRequest(path: string, query: URLSearchParams): Resolved | null {
  const clean = path.replace(/^\/+|\/+$/g, '');
  const route = ROUTES.find((r) => r.pattern.test(clean));
  if (!route) return null;

  const search = new URLSearchParams();
  for (const name of route.params) {
    const value = query.get(name);
    if (value === null || value === '') continue;
    if (!VALUE.test(value)) return null;
    if (name === 'append_to_response') {
      const parts = value.split(',').filter((p) => APPEND_ALLOWED.has(p));
      if (parts.length) search.set(name, parts.slice(0, 8).join(','));
      continue;
    }
    if (name === 'page') {
      const page = Number(value);
      if (!Number.isInteger(page) || page < 1 || page > 500) return null;
    }
    search.set(name, value);
  }
  search.set('include_adult', 'false'); // family app: always, on every route
  search.sort(); // stable cache keys
  return { path: clean, search, ttl: route.ttl };
}

/**
 * The TMDB path of a proxy request: the `path` parameter (`/api/tmdb?path=movie/603`), or, for
 * the older form, the part of the URL after `/api/tmdb/`. A multi-level catch-all file name
 * isn't used: Vercel only matched a single level of it, so every deeper path was a 404.
 */
export function tmdbPathOf(url: URL): string {
  const given = url.searchParams.getAll('path').flatMap((p) => p.split('/'));
  if (given.some(Boolean)) return given.filter(Boolean).join('/');
  const own = url.pathname.replace(/^\/api\/tmdb\/?/, '');
  return own.includes('[') ? '' : own;
}
