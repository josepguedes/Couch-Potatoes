/**
 * The daily Top 10: which titles are "the ones people watch and like", and a snapshot so the
 * list stays the same all day and changes when the day does.
 */
import { dateOf, kindOf, type MediaKind, type MediaSummary } from '@/lib/tmdb/types';
import { isUnreleased, isoDay } from '@/features/upcoming/release';

/** Fewer votes than this say nothing about whether people like it. */
export const MIN_VOTES = 150;
/** New releases have had less time to collect votes. */
export const MIN_VOTES_NEW = 40;
/** Below this, people don't like it enough to put it in a Top 10. */
export const MIN_RATING = 6.2;

/**
 * Orders titles by how much they are watched and how well they are liked. `lists` are TMDB
 * lists, each already ordered by what is watched most (today's trending first: it counts
 * most). A title near the top of several lists scores high; its rating adds to that.
 * Unreleased, unrated or poster-less titles are left out. With `recent` (ids of what came
 * out lately or is airing now), only those can be in the list: no all-time favourites.
 */
export function rankTitles(
  lists: MediaSummary[][],
  now = new Date(),
  recent?: ReadonlySet<number>,
): MediaSummary[] {
  const WEIGHT = [1, 0.6, 0.4]; // the first list (today) counts most
  const scores = new Map<number, { item: MediaSummary; watched: number }>();
  lists.forEach((list, li) => {
    const w = WEIGHT[li] ?? 0.3;
    list.forEach((item, rank) => {
      const entry = scores.get(item.id) ?? { item, watched: 0 };
      entry.watched += w * (1 - rank / Math.max(list.length, 1));
      scores.set(item.id, entry);
    });
  });
  const totalWeight = lists.reduce((n, _, i) => n + (WEIGHT[i] ?? 0.3), 0) || 1;

  return [...scores.values()]
    .filter(
      ({ item }) =>
        item.poster_path &&
        (!recent || recent.has(item.id)) &&
        item.vote_count >= (recent ? MIN_VOTES_NEW : MIN_VOTES) &&
        item.vote_average >= MIN_RATING &&
        !isUnreleased(dateOf(item), now),
    )
    .map(({ item, watched }) => {
      const liked = Math.min(1, Math.max(0, (item.vote_average - MIN_RATING) / (9 - MIN_RATING)));
      return { item, score: 0.65 * (watched / totalWeight) + 0.35 * liked };
    })
    .sort((a, b) => b.score - a.score || b.item.vote_count - a.item.vote_count)
    .map((x) => x.item);
}

// ─── The day's snapshot ───────────────────────────────────────────────────────

const KEY = 'cp.top10.v2.'; // v2: new and airing only (the first lists had all-time titles)

export type Snapshot = MediaSummary[];

/** What a poster needs, nothing more: keeps the saved list small. */
const slim = (m: MediaSummary, kind: MediaKind): MediaSummary => ({
  id: m.id,
  media_type: kindOf(m, kind),
  title: m.title,
  name: m.name,
  original_title: m.original_title,
  original_name: m.original_name,
  overview: m.overview.slice(0, 240),
  poster_path: m.poster_path,
  backdrop_path: m.backdrop_path,
  release_date: m.release_date,
  first_air_date: m.first_air_date,
  vote_average: m.vote_average,
  vote_count: m.vote_count,
});

export function readSnapshot(kind: MediaKind, day = isoDay()): Snapshot | null {
  try {
    const raw = localStorage.getItem(`${KEY}${kind}.${day}`);
    const list = raw ? (JSON.parse(raw) as Snapshot) : null;
    return Array.isArray(list) && list.length >= 3 ? list : null;
  } catch {
    return null;
  }
}

/** Saves today's list for `kind` and forgets the earlier days'. */
export function writeSnapshot(kind: MediaKind, list: MediaSummary[], day = isoDay()): void {
  try {
    const mine = `${KEY}${kind}.`;
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k?.startsWith(mine) && k !== `${mine}${day}`) localStorage.removeItem(k);
    }
    localStorage.setItem(`${mine}${day}`, JSON.stringify(list.map((m) => slim(m, kind))));
  } catch {
    // storage full or blocked: the list is just worked out again next time
  }
}
