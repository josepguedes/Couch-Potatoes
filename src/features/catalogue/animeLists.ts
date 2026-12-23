import { isoDay } from '@/features/upcoming/release';
import type { Params } from '@/lib/tmdb/client';
import { animeParams } from '@/lib/tmdb/hooks';
import type { MediaKind } from '@/lib/tmdb/types';

export type Query = { path: string; params: Params };

export const discover = (kind: MediaKind, extra: Params): Query => ({
  path: `discover/${kind}`,
  params: { ...animeParams(), ...extra },
});

/** `days` ago, as TMDB's date filters want it. */
export function recentDay(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return isoDay(d);
}

/** Started within `months`, with an episode out in the last days: what the carousel shows. */
export const newAnime = (months: number, withinDays: number): Query =>
  discover('tv', {
    'first_air_date.gte': recentDay(months * 30),
    'air_date.gte': recentDay(withinDays),
    'air_date.lte': isoDay(),
    sort_by: 'popularity.desc',
    'vote_count.gte': 20,
  });
export const freshAnime = () => newAnime(9, 14);
