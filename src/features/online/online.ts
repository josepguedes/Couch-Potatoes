import type { MediaKind } from '@/lib/tmdb/types';

export type Watching = {
  kind: MediaKind;
  id: number;
  title: string;
  season?: number;
  episode?: number;
  /** TMDB's name of the picture ("/abc.jpg"). */
  picture?: string;
  /** Sent from this device to a television. */
  onTv?: boolean;
  since: number;
};
export type Place = 'app' | 'phone' | 'web' | 'tv';
export type Here = { place: Place; since: number; watching: Watching | null };

const PLACES: Place[] = ['app', 'phone', 'web', 'tv'];
const number = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/** The picture's name out of its address. */
export const pictureName = (url: string | null | undefined) =>
  url?.match(/\/[\w-]+\.(?:jpg|png|webp)$/)?.[0];

/** Watching goes before looking around, and then the latest to arrive. */
const before = (a: Here, b: Here) =>
  Number(!!b.watching) - Number(!!a.watching) || b.since - a.since;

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
    onTv: w.onTv === true,
    since: number(w.since) ?? 0,
  };
}

/**
 * Where each person online is, by account: one entry for each kind of device, those watching
 * first.
 */
export function peopleOnline(state: Record<string, unknown[]>): Record<string, Here[]> {
  const people: Record<string, Here[]> = {};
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
      const all = (people[user] ??= []);
      const same = all.findIndex((x) => x.place === place);
      if (same < 0) all.push(here);
      else if (before(here, all[same]!) < 0) all[same] = here;
    }
    people[user]?.sort(before);
  }
  return people;
}
