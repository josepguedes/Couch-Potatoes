/**
 * Series are numbered differently by TMDB (what this app shows) and by IMDb / Cinemeta (what
 * Stremio and its addons use): split or merged seasons, specials, anime. Asking an addon
 * for TMDB's "S2 E5" can find nothing even though the episode is there as "S1 E30". The
 * two lists agree on when each episode aired, so the date (then the name) tells which is which.
 */

export type EpisodeRef = { season: number; episode: number };
export type MetaVideo = { season: number; episode: number; released: string | null; name: string };
export type WantedEpisode = EpisodeRef & { air_date: string | null; name: string | null };

const DAY = 86_400_000;
const norm = (s: string | null | undefined) =>
  (s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');

const day = (iso: string | null | undefined) => {
  const t = Date.parse(`${(iso ?? '').slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(t) ? null : t;
};

/**
 * The same episode under the other numbering: null when it is numbered the same (nothing to
 * try), or when it can't be told with certainty (a wrong episode must never be played).
 */
export function mapEpisode(want: WantedEpisode, videos: MetaVideo[]): EpisodeRef | null {
  const regular = videos.filter((v) => v.season > 0);
  const aired = day(want.air_date);
  const near = (v: MetaVideo) => {
    const d = day(v.released);
    return aired !== null && d !== null && Math.abs(d - aired) <= DAY;
  };
  const sameNumber = regular.find((v) => v.season === want.season && v.episode === want.episode);
  // Same number and it aired when we say (or one of the two has no date): it is the same.
  if (sameNumber && (aired === null || day(sameNumber.released) === null || near(sameNumber))) {
    return null;
  }

  const name = norm(want.name);
  // A name alone must be distinctive; among the episodes of one day any match will do.
  const byName = (list: MetaVideo[], min: number) =>
    name.length >= min ? list.filter((v) => norm(v.name) === name) : [];

  if (aired !== null) {
    const onTheDay = regular.filter(near);
    if (onTheDay.length === 1) return pick(onTheDay[0]!, want);
    // Several that day (a double bill): the one with our name, else give up.
    const named = byName(onTheDay, 2);
    if (named.length === 1) return pick(named[0]!, want);
    return null;
  }
  const named = byName(regular, 4);
  return named.length === 1 ? pick(named[0]!, want) : null;
}

const pick = (v: MetaVideo, want: EpisodeRef): EpisodeRef | null =>
  v.season === want.season && v.episode === want.episode
    ? null
    : { season: v.season, episode: v.episode };
