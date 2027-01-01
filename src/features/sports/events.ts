/*
 * Live events made from the calendar. The sports addon only lists a match once it is on, and
 * often not under the channel that shows it. Each match of today is read off the calendar and
 * turned into a live one (its title and crests) from half an hour before it starts, with the
 * channels that carry it, which are found, best first, by:
 *  1. the TV guide of the addon, when it names the game;
 *  2. the guide of Sport TV, which says on which of its channels (1, 2, 3…) the game is;
 *  3. the schedule of DAZN, which says the game is on DAZN (it doesn't say on which of its channels);
 *  4. the broadcaster that holds the rights, when no guide is known.
 */
import { broadcastersOf } from './broadcasters';
import { gameOf, sameGame, sameTeam } from './guide';
import type { Fixture } from './schedule';
import { DAZN, daznFixtures, type DaznEntry } from './dazn';
import { guideSport, sportTvChannel, type SportTvEntry } from './sportTv';
import { channelName, isChannel, qualityScore, type SportsItem } from './sports';

/** How long before the start a match can be opened. */
export const OPENS_BEFORE_MS = 30 * 60_000;

/** How long a match lasts, by sport; the rest take `DEFAULT_MS`. */
const DURATION_MS: Record<string, number> = {
  Football: 2.5 * 3_600_000,
  Basketball: 3 * 3_600_000,
  Motorsport: 3 * 3_600_000,
  'American Football': 4 * 3_600_000,
  Baseball: 4 * 3_600_000,
  Tennis: 6 * 3_600_000,
  Fight: 5 * 3_600_000,
};
const DEFAULT_MS = 3.5 * 3_600_000;

/** How many channels are offered for one match. */
const CHANNELS = 8;

/** How the addon marks the channels of Portugal (`vavoo_SPORT TV 1|group:pt`). */
const PORTUGUESE = /(group:|[_|.-])pt$/i;

/** FIFA+, the free channel of FIFA. */
const FIFA_PLUS = /\bfifa\s?\+/i;

/** The name a broadcaster has on a TV guide. */
const CHANNEL_OF: Record<string, RegExp> = {
  'Sport TV': /sport\s?tv/i,
  DAZN: /dazn/i,
  'Benfica TV': /benfica/i,
  'TVI / V+': /\btvi\b/i,
};

export const endOf = (f: Fixture) => f.start + (DURATION_MS[f.sport] ?? DEFAULT_MS);

/** The title of a match: who plays, or the name of the event. */
export const titleOf = (f: Fixture) =>
  f.teams.length === 2 ? f.teams.map((t) => t.name).join(' vs ') : f.name;

/** How long before the start the player opens: until then the card counts down. */
export const PLAYS_BEFORE_MS = 5 * 60_000;

/** How long past its usual length a game the schedule still says is on is kept, in ms. */
const OVERTIME_MS = 2 * 3_600_000;

/**
 * Whether the match is over: the schedule says so, else when it should have ended by now. A game
 * that runs long (extra time, a delay) stays for as long as the schedule says it is being played.
 */
export const isOver = (f: Fixture, now: number) =>
  f.state === 'post' || now >= endOf(f) + (f.state === 'in' ? OVERTIME_MS : 0);

/** Whether the match is on the list: from half an hour before it starts until it is over. */
export const isOpen = (f: Fixture, now: number) =>
  now >= f.start - OPENS_BEFORE_MS && !isOver(f, now);

/** Channels whose guide has this match on, around the time it is played. */
function guided(f: Fixture, channels: SportsItem[]): SportsItem[] {
  if (f.teams.length !== 2) return [];
  const teams: [string, string] = [f.teams[0]!.name, f.teams[1]!.name];
  return channels.filter((c) =>
    c.programmes?.some((p) => {
      if (p.end <= f.start - OPENS_BEFORE_MS || p.start >= endOf(f)) return false;
      const game = gameOf(p.title);
      return Boolean(game && sameGame(game.teams, teams));
    }),
  );
}

/** Programmes about a game, not the game: its preview, its summary… */
const SHOW = /^(antevis|resumo|p[óo]s[- ]jogo|balan[çc]o|especial|magazine)/i;

/** The channels of the addon that Sport TV's guide puts this game on. */
function onSportTv(f: Fixture, channels: SportsItem[], guide: SportTvEntry[]): SportsItem[] {
  if (f.teams.length !== 2) return [];
  const teams: [string, string] = [f.teams[0]!.name, f.teams[1]!.name];
  const on = new Set(
    guide.flatMap((e) => {
      if (e.end <= f.start - OPENS_BEFORE_MS || e.start >= endOf(f)) return [];
      if (SHOW.test(e.title)) return [];
      const game = gameOf(e.title);
      return game && sameGame(game.teams, teams) ? [e.channel] : [];
    }),
  );
  return channels.filter((c) => {
    const n = sportTvChannel(c.name);
    return n !== null && on.has(n);
  });
}

/** The channels of DAZN, when its schedule lists this game. */
function onDazn(f: Fixture, channels: SportsItem[], guide: DaznEntry[]): SportsItem[] {
  const entry = daznOf(f, guide);
  if (!entry) return [];
  // What DAZN lists as free is the FIFA+ broadcast: on its channel, and not on those of DAZN.
  const on = entry.free ? FIFA_PLUS : CHANNEL_OF.DAZN!;
  return channels.filter((c) => on.test(c.name));
}

/** The crests of both sides, from the calendar or else from DAZN; none if one is missing. */
function crests(f: Fixture, guide: DaznEntry[] | undefined): string[] {
  const own = f.teams.flatMap((t) => (t.logo ? [t.logo] : []));
  if (own.length === 2) return own;
  const found = daznOf(f, guide)?.logos ?? [];
  // DAZN names the sides in its own order: the crest goes with the team of the same name.
  const entry = daznOf(f, guide);
  if (found.length !== 2 || !entry) return own;
  const home = sameTeam(entry.teams[0]!, f.teams[0]!.name);
  return home ? found : [found[1]!, found[0]!];
}

/** DAZN's entry for this game, which also carries its banner. */
function daznOf(f: Fixture, guide: DaznEntry[] | undefined): DaznEntry | undefined {
  if (f.teams.length !== 2) return undefined;
  const teams: [string, string] = [f.teams[0]!.name, f.teams[1]!.name];
  return guide?.find(
    (e) =>
      e.teams.length === 2 &&
      e.end > f.start - OPENS_BEFORE_MS &&
      e.start < endOf(f) &&
      sameGame([e.teams[0]!, e.teams[1]!], teams),
  );
}

/** What the schedules of the broadcasters say; one that isn't known yet is left out. */
export type Guides = { sportTv?: SportTvEntry[]; dazn?: DaznEntry[] };

/** Channels of the broadcasters that hold the rights, when the guide doesn't say. */
function byRights(f: Fixture, channels: SportsItem[]): SportsItem[] {
  const names = broadcastersOf(f).flatMap((b) => CHANNEL_OF[b.name] ?? []);
  return channels.filter((c) => names.some((re) => re.test(c.name)));
}

/**
 * The ids of the channels to try for a game, best first. A channel of Portugal before the same
 * name from elsewhere; every version of a channel goes in, its backups too (after its own feeds),
 * because what a name says about the picture is often wrong: the player compares what they show.
 */
function bestOf(items: SportsItem[], canPlayHevc: boolean): string[] {
  const rank = (c: SportsItem) =>
    (PORTUGUESE.test(c.id) ? 1000 : 0) +
    qualityScore(c.name, canPlayHevc) -
    (/\(\s*backup\s*\)/i.test(c.name) ? 500 : 0);
  const versions = new Map<string, SportsItem[]>();
  for (const c of items) {
    const key = channelName(c.name).toUpperCase();
    versions.set(key, [...(versions.get(key) ?? []), c]);
  }
  const portuguese = (list: SportsItem[]) => list.some((c) => PORTUGUESE.test(c.id));
  // The channels of Portugal first: the player keeps to the first channel while it plays.
  return [...versions]
    .sort(
      ([a, x], [b, y]) =>
        Number(portuguese(y)) - Number(portuguese(x)) ||
        a.localeCompare(b, 'en', { numeric: true }),
    )
    .slice(0, CHANNELS)
    .flatMap(([, list]) =>
      list
        .sort((x, y) => rank(y) - rank(x))
        .slice(0, 8)
        .map((c) => c.id),
    );
}

/**
 * The matches of the calendar that can be opened now and that the addon doesn't list yet, each
 * as a live one. A match with no channel to carry it isn't made: there would be nothing to play.
 */
export function eventsOf(
  fixtures: Fixture[],
  listed: SportsItem[],
  now: number,
  canPlayHevc = true,
  guides: Guides = {},
): SportsItem[] {
  const channels = listed.filter(isChannel);
  const matches = listed
    .filter((m) => !isChannel(m))
    .map((m) => gameOf(m.name)?.teams)
    .filter((t): t is [string, string] => Boolean(t));
  const best = (items: SportsItem[]) => bestOf(items, canPlayHevc);

  return fixtures.flatMap((f): SportsItem[] => {
    if (!isOpen(f, now)) return [];
    const teams = f.teams.map((t) => t.name);
    let carriers = guided(f, channels);
    if (!carriers.length && f.competition === DAZN)
      carriers = onDazn(f, channels, guides.dazn ?? []);
    // The guide of Sport TV is the proof of where a game is: rights are not asked for.
    if (!carriers.length && guides.sportTv) carriers = onSportTv(f, channels, guides.sportTv);
    const rights = broadcastersOf(f).map((b) => b.name);
    if (!carriers.length && guides.dazn && rights.includes('DAZN'))
      carriers = onDazn(f, channels, guides.dazn);
    // A game the addon lists already keeps its own channels, unless a guide puts it on ours.
    if (
      !carriers.length &&
      teams.length === 2 &&
      matches.some((m) => sameGame(m, [teams[0]!, teams[1]!]))
    )
      return [];
    // A broadcaster whose schedule is known and doesn't have the game doesn't show it: putting
    // it on some channel of that broadcaster would show another game.
    const known = (name: string) => (name === 'Sport TV' ? guides.sportTv : guides.dazn);
    if (
      !carriers.length &&
      rights.length &&
      rights.every((n) => ['Sport TV', 'DAZN'].includes(n) && known(n))
    )
      return [];
    if (!carriers.length && f.competition === DAZN) return [];
    const ids = best(carriers.length ? carriers : byRights(f, channels));
    if (!ids.length) return [];
    return [
      {
        id: `event:${f.id}`,
        name: titleOf(f),
        // DAZN's banner when it has the game; else the crests are drawn on a banner of our own.
        poster: daznOf(f, guides.dazn)?.image ?? null,
        // The crests of the calendar; those of DAZN when the calendar has none.
        logos: crests(f, guides.dazn),
        when: new Date(f.start).toISOString(),
        opensAt: f.start - PLAYS_BEFORE_MS,
        genres: [f.sport, f.league],
        ids,
      },
    ];
  });
}

/**
 * The calendar's matches with those only DAZN lists (of the sports followed) added: a game the
 * calendar already has isn't made twice.
 */
export function withDazn(fixtures: Fixture[], entries: DaznEntry[] | undefined, sports: string[]) {
  const known = fixtures.filter((f) => f.teams.length === 2);
  const extra = daznFixtures(entries ?? []).filter(
    (d) =>
      sports.includes(d.sport) &&
      !known.some(
        (f) =>
          Math.abs(f.start - d.start) < 3 * 3_600_000 &&
          sameGame([f.teams[0]!.name, f.teams[1]!.name], [d.teams[0]!.name, d.teams[1]!.name]),
      ),
  );
  return [...fixtures, ...extra];
}

/**
 * What the addon lists, without the games that a guide has put on a channel of ours (those are
 * in `events`): the channels of the guide are the right ones, the addon's may be of any country.
 */
export function withoutPlaced(listed: SportsItem[], events: SportsItem[]): SportsItem[] {
  const placed = events
    .map((e) => gameOf(e.name)?.teams)
    .filter((t): t is [string, string] => Boolean(t));
  if (!placed.length) return listed;
  return listed.filter((m) => {
    if (isChannel(m)) return true;
    const game = gameOf(m.name)?.teams;
    return !(game && placed.some((p) => sameGame(game, p)));
  });
}

const titleCase = (name: string) =>
  name
    .toLowerCase()
    .replace(/(^|[\s.-])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());

/**
 * The games Sport TV's own guide has on, made live on its Portuguese channel: a game of a sport
 * the calendar doesn't follow has no other way to get here, and the addon lists it only with
 * channels of other countries. A game already made from the calendar is not made twice.
 */
export function sportTvEvents(
  guide: SportTvEntry[] | undefined,
  listed: SportsItem[],
  made: SportsItem[],
  now: number,
  canPlayHevc = true,
  /** The sports the viewer follows: a game of another one is not made. */
  followed: string[] = [],
): SportsItem[] {
  if (!guide?.length) return [];
  const channels = listed.filter(isChannel);
  const have = made
    .map((e) => gameOf(e.name)?.teams)
    .filter((t): t is [string, string] => Boolean(t));
  return guide.flatMap((e): SportsItem[] => {
    if (now < e.start - OPENS_BEFORE_MS || now >= e.end || SHOW.test(e.title)) return [];
    const game = gameOf(e.title);
    if (!game || have.some((t) => sameGame(t, game.teams))) return [];
    const sport = guideSport(e.sport);
    if (!sport || !followed.includes(sport)) return [];
    const ids = bestOf(
      channels.filter((c) => sportTvChannel(c.name) === e.channel),
      canPlayHevc,
    );
    if (!ids.length) return [];
    // The addon may list the game too: its sport, league and picture are borrowed.
    const same = listed.find((m) => {
      const teams = gameOf(m.name)?.teams;
      return !isChannel(m) && teams && sameGame(teams, game.teams);
    });
    have.push(game.teams);
    return [
      {
        id: `event:sporttv:${e.channel}:${e.start}`,
        name: game.teams.map(titleCase).join(' vs '),
        poster: same?.poster ?? e.image ?? null,
        when: new Date(e.start).toISOString(),
        opensAt: e.start - PLAYS_BEFORE_MS,
        genres: [sport, e.league ?? ''].filter(Boolean),
        ids,
      },
    ];
  });
}

/** The games the addon lists that are over, by the schedule of the calendar, left out. */
export function withoutOver(listed: SportsItem[], fixtures: Fixture[], now: number): SportsItem[] {
  const over = fixtures
    .filter(
      (f) => f.teams.length === 2 && Math.abs(f.start - now) < 12 * 3_600_000 && isOver(f, now),
    )
    .map((f): [string, string] => [f.teams[0]!.name, f.teams[1]!.name]);
  if (!over.length) return listed;
  return listed.filter((m) => {
    if (isChannel(m)) return true;
    const game = gameOf(m.name)?.teams;
    return !(game && over.some((t) => sameGame(game, t)));
  });
}
