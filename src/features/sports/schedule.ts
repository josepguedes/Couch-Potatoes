/*
 * The matches of the coming days, from ESPN's public scoreboards (no key; they are not a
 * documented API, so a change there can empty the calendar). The addon only knows what is on now.
 */

const BASE = 'https://site.api.espn.com/apis/site/v2/sports';

/** How far ahead the calendar looks. */
export const DAYS = 28;

/** By the addon's name of each sport: the competitions followed. */
export const COMPETITIONS: Record<string, string[]> = {
  Football: [
    'soccer/por.1',
    'soccer/uefa.champions',
    'soccer/uefa.europa',
    'soccer/eng.1',
    'soccer/esp.1',
    'soccer/ita.1',
    'soccer/ger.1',
    'soccer/fra.1',
    'soccer/eng.2',
    'soccer/ksa.1',
  ],
  Motorsport: ['racing/f1'],
  Basketball: ['basketball/nba'],
  Baseball: ['baseball/mlb'],
  Tennis: ['tennis/atp', 'tennis/wta'],
  'American Football': ['football/nfl'],
  Hockey: ['hockey/nhl'],
  Fight: ['mma/ufc'],
};

export type Team = { name: string; logo: string | null };

export type Fixture = {
  id: string;
  sport: string;
  /** The schedule's id of the competition, as in `COMPETITIONS`. */
  competition: string;
  league: string;
  name: string;
  /** Home first; empty when it isn't two teams (a race, a tournament, a fight night). */
  teams: Team[];
  start: number;
  /** What the schedule says of it: not begun, being played, or over (DAZN's own say nothing). */
  state?: 'pre' | 'in' | 'post';
};

type Raw = Record<string, unknown>;
const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Raw) : {});
const list = (v: unknown) => (Array.isArray(v) ? v.map(obj) : []);
const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** The Monday of this week, midnight: the calendar shows the days gone of the week too. */
export const weekStart = (now: number) => weeksAhead(now)[0]!;

/** What was played since this week began and what is still to come, until `DAYS` days from now. */
export function parseFixtures(
  data: unknown,
  sport: string,
  now: number,
  competition = '',
): Fixture[] {
  const league = str(list(obj(data).leagues)[0]?.name);
  const until = now + DAYS * 86_400_000;
  return list(obj(data).events).flatMap((e): Fixture[] => {
    const start = Date.parse(str(e.date));
    if (!str(e.id) || !str(e.name) || !(start >= weekStart(now) && start <= until)) return [];
    const state = str(obj(obj(e.status).type).state);
    if (state !== 'pre' && state !== 'in' && state !== 'post') return [];
    const teams = list(list(e.competitions)[0]?.competitors)
      .sort((a, b) => Number(str(b.homeAway) === 'home') - Number(str(a.homeAway) === 'home'))
      .flatMap((c): Team[] => {
        const team = obj(c.team);
        const name = str(team.shortDisplayName) || str(team.displayName);
        return name ? [{ name, logo: str(team.logo) || null }] : [];
      });
    return [
      {
        id: `${sport}:${str(e.id)}`,
        sport,
        competition,
        league,
        name: str(e.name),
        teams: teams.length === 2 ? teams : [],
        start,
        state,
      },
    ];
  });
}

/** `202612`, and the next month too when the days ahead reach into it. */
export function monthsAhead(now: number): string[] {
  const month = (t: number) => new Date(t).toISOString().slice(0, 7).replace('-', '');
  return [...new Set([month(weekStart(now)), month(now), month(now + DAYS * 86_400_000)])];
}

/** The coming matches of these sports, soonest first. A competition that fails is left out. */
export async function fetchFixtures(sports: string[], signal?: AbortSignal): Promise<Fixture[]> {
  const now = Date.now();
  const asked = sports.flatMap((sport) =>
    (COMPETITIONS[sport] ?? []).flatMap((competition) =>
      monthsAhead(now).map(async (month) => {
        const res = await fetch(`${BASE}/${competition}/scoreboard?dates=${month}&limit=500`, {
          signal,
        });
        if (!res.ok) throw new Error(`Schedule request failed (${res.status})`);
        return parseFixtures(await res.json(), sport, now, competition);
      }),
    ),
  );
  const replies = await Promise.allSettled(asked);
  if (replies.length && replies.every((r) => r.status === 'rejected'))
    throw new Error('No schedule answered');
  const all = replies.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
  return [...new Map(all.map((f) => [f.id, f])).values()].sort((a, b) => a.start - b.start);
}

/** The days of the calendar, in whole weeks from Monday, as midnights of the viewer's own. */
export function weeksAhead(now: number): number[] {
  const day = new Date(now);
  day.setHours(0, 0, 0, 0);
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7));
  const days: number[] = [];
  // By date and not by hours: a day the clocks change has 23 or 25.
  while (day.getTime() <= now + DAYS * 86_400_000 || days.length % 7) {
    days.push(day.getTime());
    day.setDate(day.getDate() + 1);
  }
  return days;
}

/** By the viewer's own days. */
export function byDay(fixtures: Fixture[]): { day: number; fixtures: Fixture[] }[] {
  const days = new Map<number, Fixture[]>();
  for (const f of fixtures) {
    const day = new Date(f.start).setHours(0, 0, 0, 0);
    days.set(day, [...(days.get(day) ?? []), f]);
  }
  return [...days].map(([day, found]) => ({ day, fixtures: found }));
}
