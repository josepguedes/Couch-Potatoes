/**
 * Matches read off the TV guide of a live TV addon: what each channel is showing now. A game the
 * sports addon already has gains those channels as more servers; one only the guide knows of
 * becomes a match of its own, when the guide says it is live.
 */
import type { SportsItem } from './sports';

export type Programme = { title: string; start: number; end: number };

/** A channel of the guide and what it shows. */
export type Guided = SportsItem & { programmes: Programme[] };

/** How many channels are tried for one match. */
const CHANNELS = 6;

const LIVE = /\b(live|direto|directo|ao vivo|en vivo|en direct|diretta)\b:?/i;
const PAST = /\b(highlights|hlts|replay|rpt|repeat|resumo|classic|review)\b|\b\d\d\/\d\d\b/i;
const VERSUS = /\s+(?:v|vs\.?|x|-|–)\s+/i;

export type Game = { league: string | null; teams: [string, string] };

/** `Live PL: Everton v Manchester City` → the competition and who plays. */
export function gameOf(title: string): Game | null {
  const bare = title
    .replace(LIVE, ' ')
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .trim();
  const colon = bare.lastIndexOf(':');
  const teams = bare
    .slice(colon + 1)
    .split(VERSUS)
    .map((t) => t.trim());
  if (teams.length !== 2 || !teams[0] || !teams[1]) return null;
  return {
    league: colon > 0 ? bare.slice(0, colon).trim() || null : null,
    teams: [teams[0], teams[1]],
  };
}

const words = (team: string) =>
  team
    .normalize('NFD')
    .replace(/\p{M}|['’.]/gu, '')
    .toLowerCase()
    .replace(/\butd\b/g, 'united')
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !['fc', 'cf', 'afc', 'sc'].includes(w));

/** `Man City` is `Manchester City FC`: word by word, one name shortens the other. */
export function sameTeam(a: string, b: string): boolean {
  const covers = (short: string[], long: string[]) =>
    short.length > 0 && short.every((w) => long.some((l) => l.startsWith(w)));
  return covers(words(a), words(b)) || covers(words(b), words(a));
}

export const sameGame = ([a, b]: Game['teams'], [c, d]: Game['teams']) =>
  (sameTeam(a, c) && sameTeam(b, d)) || (sameTeam(a, d) && sameTeam(b, c));

export function withGuide(matches: SportsItem[], channels: Guided[], now: number): SportsItem[] {
  const out = matches.map((m) => ({ ...m, ids: [m.id] }));
  const known = out.map((m) => ({ item: m, game: gameOf(m.name) }));
  // Those the guide calls live first, so that they make the match the others then join.
  const showing = channels
    .flatMap((channel) =>
      channel.programmes
        .filter((p) => p.start <= now && now < p.end && !PAST.test(p.title))
        .flatMap((p) => {
          const game = gameOf(p.title);
          return game ? [{ channel, game, live: LIVE.test(p.title) }] : [];
        }),
    )
    .sort((a, b) => Number(b.live) - Number(a.live));
  for (const { channel, game, live } of showing) {
    let found = known.find((k) => k.game && sameGame(k.game.teams, game.teams));
    if (!found) {
      if (!live) continue;
      const sport = channel.genres[0] ?? 'Sports';
      const name = game.teams.join(' vs ');
      const item = {
        id: `guide:${name.toLowerCase()}`,
        name,
        poster: channel.poster,
        when: null,
        genres: game.league ? [sport, game.league] : [sport],
        ids: [] as string[],
      };
      out.push(item);
      found = { item, game };
      known.push(found);
    }
    if (found.item.ids.length < CHANNELS && !found.item.ids.includes(channel.id))
      found.item.ids.push(channel.id);
  }
  return out;
}
