/**
 * Feeds that the addon lists under one channel but that show another (found by looking at what
 * each one actually plays: the logo on screen is not the channel's). The name on a source says
 * nothing of this, so they are left out by name: the channel and the copy number of the feed.
 */
const WRONG = new Set([
  // TVP Sport (Poland).
  'SPORT TV 1 (2)',
  // DAZN 4 and DAZN 5.
  'SPORT TV 4 (2)',
  'SPORT TV 4 HD',
  'SPORT TV 5 (2)',
  // National Geographic Wild.
  'FUEL TV (1)',
]);

/** `[🏠] SPORT TV 1 (2) (Clean)` is the feed `SPORT TV 1 (2)`, whichever way it is served. */
export function feedOf(title: string): string {
  return title
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\(\s*(clean|v2|no-?freeze|play3)\s*\)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

export const isWrongFeed = (s: { title: string | null; name: string | null }): boolean =>
  WRONG.has(feedOf(s.title ?? s.name ?? ''));
