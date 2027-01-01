/* What a viewer follows, as it is kept in their account. */
import { sameTeam } from './guide';

export type SportPrefs = {
  /** Null before the first choice. */
  sports: string[] | null;
  /** Competitions of those sports left out of the calendar. */
  off: string[];
  /** Favourite teams, as `teamKey` names them. */
  teams: string[];
  /** Matches picked from the calendar, as `id@start`. */
  games: string[];
};

export const teamKey = (sport: string, team: string) => `${sport}:${team}`;

/** The calendar and the addon don't write names alike: `Man City` is `Manchester City`. */
const isKey = (key: string, sport: string, team: string) =>
  key.startsWith(`${sport}:`) && sameTeam(key.slice(sport.length + 1), team);

export const isFavourite = (teams: string[], sport: string, team: string) =>
  teams.some((key) => isKey(key, sport, team));

/** The favourites with this team added, or taken out under whichever name it was saved. */
export const toggledTeam = (teams: string[], sport: string, team: string) =>
  isFavourite(teams, sport, team)
    ? teams.filter((key) => !isKey(key, sport, team))
    : [...teams, teamKey(sport, team)];

const idOf = (game: string) => game.slice(0, game.lastIndexOf('@'));

export const isPicked = (games: string[], id: string) => games.some((g) => idOf(g) === id);

/** The picked matches with this one added or taken out; those over for a day are let go. */
export const toggledGame = (
  games: string[],
  { id, start }: { id: string; start: number },
  now: number,
) => {
  const kept = games.filter(
    (g) => idOf(g) !== id && Number(g.slice(g.lastIndexOf('@') + 1)) > now - 86_400_000,
  );
  return isPicked(games, id) ? kept : [...kept, `${id}@${start}`];
};

const strings = (v: unknown) =>
  Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : null;

/** Anything missing or malformed reads as not chosen. */
export function readPrefs(data: unknown): SportPrefs {
  const o = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  return {
    sports: strings(o.sports),
    off: strings(o.off) ?? [],
    teams: strings(o.teams) ?? [],
    games: strings(o.games) ?? [],
  };
}
