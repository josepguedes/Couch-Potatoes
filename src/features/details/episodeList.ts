import type { Episode } from '@/lib/tmdb/types';

/** Long seasons (anime run for 100+) are shown this many at a time. */
export const EPISODES_PER_PAGE = 24;

/** Which page of a long season an episode is on. */
export function pageOf(episodes: Pick<Episode, 'episode_number'>[], episode?: number | null) {
  const i = episodes.findIndex((e) => e.episode_number === episode);
  return i < 0 ? 0 : Math.floor(i / EPISODES_PER_PAGE);
}

const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** By number ("12") or by any part of the name, accents aside. */
export function findEpisodes<T extends Pick<Episode, 'episode_number' | 'name'>>(
  episodes: T[],
  text: string,
): T[] {
  const q = plain(text.trim());
  if (!q) return episodes;
  if (/^\d+$/.test(q)) {
    const exact = episodes.filter((e) => String(e.episode_number) === q);
    const rest = episodes.filter(
      (e) => String(e.episode_number).startsWith(q) && String(e.episode_number) !== q,
    );
    return [...exact, ...rest];
  }
  return episodes.filter((e) => plain(e.name).includes(q));
}
