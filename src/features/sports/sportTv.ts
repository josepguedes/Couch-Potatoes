/*
 * What each channel of Sport TV is broadcasting live, from the programme guide of its site (read
 * by `api/sport-guide`). The channels the addon lists don't say what they show, so a match is
 * placed on the channel the guide names for it.
 */
import { useQuery } from '@tanstack/react-query';

export type SportTvEntry = {
  channel: string;
  title: string;
  start: number;
  end: number;
  /** What the guide says of it: its sport (`HOQUEI NO GELO`), its competition, its picture. */
  sport?: string;
  league?: string;
  image?: string;
};

/** The sports of the app, by the guide's name for them (without accents, in capitals). */
const GUIDE_SPORTS: [RegExp, string][] = [
  [/^FUTEBOL AMERICANO|^NFL/, 'American Football'],
  [/^FUTEBOL|^FUTSAL/, 'Football'],
  [/^BASQUETEBOL|^BASKET/, 'Basketball'],
  [/^HOQUEI NO GELO/, 'Hockey'],
  [/^BASEBALL|^BEISEBOL|^BASEBOL/, 'Baseball'],
  [/^TENIS/, 'Tennis'],
  [/^AUTOMOBILISMO|^MOTOCICLISMO|^MOTOR|^FORMULA|^RALI/, 'Motorsport'],
  [/^MMA|^BOXE|^COMBATE|^UFC|^LUTA/, 'Fight'],
];

/** The sport of the app for a Sport TV guide entry, or undefined when it has none of ours. */
export function guideSport(name: string | undefined): string | undefined {
  const bare = (name ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
  return GUIDE_SPORTS.find(([re]) => re.test(bare))?.[1];
}

/** `SPORT TV 1 FHD`, `SPORT.TV1`, `Sport Tv + HD` → `1`, `1`, `+`; null when not a Sport TV one. */
export function sportTvChannel(name: string): string | null {
  const m = /\bsport\.?\s?tv\s?(?:(\d)\b|(\+|plus)(?![a-z]))/i.exec(name);
  return m ? (m[1] ?? '+') : null;
}

async function fetchGuide(signal?: AbortSignal): Promise<SportTvEntry[]> {
  const res = await fetch('/api/sport-guide', { signal });
  if (!res.ok) throw new Error(`Sport TV guide failed (${res.status})`);
  const data = (await res.json()) as { entries?: SportTvEntry[] };
  return Array.isArray(data.entries) ? data.entries : [];
}

/** The live broadcasts of Sport TV, asked again every few minutes; `undefined` while unknown. */
export function useSportTvGuide(enabled = true) {
  return useQuery({
    queryKey: ['sports', 'sport-tv-guide'],
    queryFn: ({ signal }) => fetchGuide(signal),
    enabled,
    staleTime: 5 * 60_000,
    refetchInterval: 10 * 60_000,
    retry: 1,
  });
}
