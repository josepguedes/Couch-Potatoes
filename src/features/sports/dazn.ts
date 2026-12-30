/*
 * What DAZN has on in Portugal (read by `api/dazn-guide`). It lists sports the calendar doesn't
 * (Portuguese basketball, the Spanish league, college sport…) and, for those it does, says that
 * DAZN is where they are.
 */
import { useQuery } from '@tanstack/react-query';
import type { Fixture } from './schedule';

export type DaznEntry = {
  id: string;
  title: string;
  competition: string;
  sport: string;
  teams: string[];
  start: number;
  end: number;
  image: string | null;
  free: boolean;
  logos: string[];
};

/** The sports of the app, by DAZN's Portuguese name for them. */
const SPORTS: Record<string, string> = {
  Futebol: 'Football',
  Basquetebol: 'Basketball',
  'Futebol Americano': 'American Football',
  'Hóquei no Gelo': 'Hockey',
  Basebol: 'Baseball',
  Ténis: 'Tennis',
  Automobilismo: 'Motorsport',
  Motorismo: 'Motorsport',
  MMA: 'Fight',
  Boxe: 'Fight',
};

/** The id that tells a match made from DAZN's schedule from one of the calendar. */
export const DAZN = 'dazn';

/** DAZN's matches of two sides, as the fixtures of the sports followed. */
export function daznFixtures(entries: DaznEntry[]): Fixture[] {
  return entries.flatMap((e): Fixture[] => {
    const sport = SPORTS[e.sport];
    if (!sport || e.teams.length !== 2) return [];
    return [
      {
        id: `${DAZN}:${e.id}`,
        sport,
        competition: DAZN,
        league: e.competition,
        name: e.title,
        teams: e.teams.map((name, i) => ({
          name,
          logo: e.logos.length === e.teams.length ? (e.logos[i] ?? null) : null,
        })),
        start: e.start,
      },
    ];
  });
}

async function fetchDazn(signal?: AbortSignal): Promise<DaznEntry[]> {
  const res = await fetch('/api/dazn-guide', { signal });
  if (!res.ok) throw new Error(`DAZN guide failed (${res.status})`);
  const data = (await res.json()) as { entries?: DaznEntry[] };
  return Array.isArray(data.entries) ? data.entries : [];
}

/** What DAZN has on, asked again every few minutes; `undefined` while unknown. */
export function useDaznGuide(enabled = true) {
  return useQuery({
    queryKey: ['sports', 'dazn-guide'],
    queryFn: ({ signal }) => fetchDazn(signal),
    enabled,
    staleTime: 5 * 60_000,
    refetchInterval: 10 * 60_000,
    retry: 1,
  });
}
