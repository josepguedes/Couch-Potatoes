/** The episodes of a season, as the television lists them: on the page of a series and over the
 *  film. */
import { EPISODES_PER_PAGE, pageOf } from '@/features/details/episodeList';
import { formatRuntime } from '@/features/details/pick';
import { episodeAired, formatRelease } from '@/features/upcoming/release';
import { tmdbImage } from '@/lib/tmdb/images';
import type { Episode } from '@/lib/tmdb/types';
import type { TvItem, TvRow } from './protocol';

export function episodeItem(
  ep: Episode,
  all: Episode[],
  o: {
    lang: 'pt' | 'en';
    /** For the ones without a picture of their own. */
    picture?: string;
    seen: boolean;
    /** Comes back when it is chosen, with the season and the number after it. */
    act: string;
  },
): TvItem {
  const aired = episodeAired(all, ep.episode_number);
  return {
    text: `${ep.episode_number}. ${ep.name}`,
    sub:
      !aired && ep.air_date
        ? formatRelease(ep.air_date, o.lang)
        : (formatRuntime(ep.runtime) ?? undefined),
    about: (aired && ep.overview) || undefined,
    image: tmdbImage(ep.still_path, 'w500') ?? o.picture,
    seen: o.seen || undefined,
    locked: !aired || undefined,
    act: aired ? `${o.act}:${ep.season_number}:${ep.episode_number}` : '',
  };
}

/** A long season is shown a part at a time: the part chosen, or the one with episode `here`. */
export function partOf(episodes: Episode[], picked: number | null, here?: number | null) {
  const parts = Math.ceil(episodes.length / EPISODES_PER_PAGE);
  const part = Math.min(picked ?? pageOf(episodes, here), Math.max(0, parts - 1));
  const first = part * EPISODES_PER_PAGE;
  /** The choice of the part, when there is one to make. */
  const row: TvRow | null =
    parts > 1
      ? {
          name: '',
          key: 'parts',
          shape: 'seg',
          from: part,
          items: Array.from({ length: parts }, (_, i) => ({
            text: `${i * EPISODES_PER_PAGE + 1}–${Math.min((i + 1) * EPISODES_PER_PAGE, episodes.length)}`,
            on: i === part,
            act: `part:${i}`,
          })),
        }
      : null;
  return { shown: episodes.slice(first, first + EPISODES_PER_PAGE), row };
}
