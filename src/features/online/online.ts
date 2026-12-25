import type { MediaKind } from '@/lib/tmdb/types';

export type Watching = {
  kind: MediaKind;
  id: number;
  title: string;
  season?: number;
  episode?: number;
  /** TMDB's name of the picture ("/abc.jpg"). */
  picture?: string;
  since: number;
};
export type Place = 'app' | 'phone' | 'web';
export type Here = { place: Place; since: number; watching: Watching | null };

const PLACES: Place[] = ['app', 'phone', 'web'];
const number = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/** The picture's name out of its address. */
export const pictureName = (url: string | null | undefined) =>
  url?.match(/\/[\w-]+\.(?:jpg|png|webp)$/)?.[0];

// What arrives was sent by other people's apps: only what has the right shape is shown.
function readWatching(v: unknown): Watching | null {
  if (!v || typeof v !== 'object') return null;
  const w = v as Record<string, unknown>;
  const id = number(w.id);
  if (!id || typeof w.title !== 'string' || (w.kind !== 'movie' && w.kind !== 'tv')) return null;
  return {
    kind: w.kind,
    id,
    title: w.title.slice(0, 200),
    season: number(w.season),
    episode: number(w.episode),
    picture: typeof w.picture === 'string' ? pictureName(w.picture) : undefined,
    since: number(w.since) ?? 0,
  };
}

/** Each person online, by account. Someone in two places shows where they are watching. */
export function peopleOnline(state: Record<string, unknown[]>): Record<string, Here> {
  const people: Record<string, Here> = {};
  for (const [user, places] of Object.entries(state)) {
    for (const p of places) {
      const v = p as Record<string, unknown>;
      const place = PLACES.find((x) => x === v.place);
      if (!place) continue;
      const here: Here = {
        place,
        since: number(v.since) ?? 0,
        watching: readWatching(v.watching),
      };
      const other = people[user];
      const better =
        !other ||
        (!!here.watching && !other.watching) ||
        (!!here.watching === !!other.watching && here.since > other.since);
      if (better) people[user] = here;
    }
  }
  return people;
}
