/**
 * Christmas spirit. The back office decides for everyone (`site_themes`): automatic (on
 * by itself from 1 December to 6 January), always on, or off, and whether snow falls.
 * For previewing, `?xmas=on` / `?xmas=off` overrides it in this browser only (remembered),
 * and `?xmas=auto` clears that. Snow can also be switched off by each viewer in the footer.
 */
import { useSyncExternalStore } from 'react';
import type { ThemeMode } from '@/lib/database.types';

const OVERRIDE_KEY = 'cp.xmas';
const SNOW_KEY = 'cp.snow';
const THEME_KEY = 'cp.theme.christmas';

export type Override = 'on' | 'off' | null;

/** 1 December to 6 January (Epiphany). */
export function inSeason(d: Date): boolean {
  const month = d.getMonth();
  return month === 11 || (month === 0 && d.getDate() <= 6);
}

/**
 * Time left until Christmas Day. Null once it is here (25 December) and for the days of
 * the season that follow, when there is nothing to count down to.
 */
export function untilChristmas(now: Date): { days: number; hours: number; minutes: number } | null {
  if (now.getMonth() === 0 && now.getDate() <= 6) return null;
  if (now.getMonth() === 11 && now.getDate() >= 25) return null;
  const left = new Date(now.getFullYear(), 11, 25).getTime() - now.getTime();
  const minutes = Math.floor(left / 60_000);
  return {
    days: Math.floor(minutes / 1440),
    hours: Math.floor(minutes / 60) % 24,
    minutes: minutes % 60,
  };
}

/** This browser's preview choice wins, then the back office's, then the calendar. */
export function resolveChristmas(d: Date, local: Override, server: ThemeMode = 'auto'): boolean {
  if (local) return local === 'on';
  if (server !== 'auto') return server === 'on';
  return inSeason(d);
}

/** The value `?xmas=` asks for: 'auto' clears the override. */
export function parseOverride(value: string | null): Override | 'auto' | undefined {
  return value === 'on' || value === 'off' || value === 'auto' ? value : undefined;
}

const read = (key: string): string | null => {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string | null) => {
  if (typeof window === 'undefined') return;
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // private mode: the choice just isn't remembered
  }
};

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** What the back office says, kept from the last visit so the page doesn't flash. */
export type ServerTheme = { mode: ThemeMode; snow: boolean };

function cachedTheme(): ServerTheme {
  try {
    const v = JSON.parse(read(THEME_KEY) ?? 'null') as Partial<ServerTheme> | null;
    if (v && (v.mode === 'auto' || v.mode === 'on' || v.mode === 'off')) {
      return { mode: v.mode, snow: v.snow !== false };
    }
  } catch {
    // unreadable: start from the default
  }
  return { mode: 'auto', snow: true };
}
let server: ServerTheme = cachedTheme();

/** Called with the fetched setting (and straight after an admin changes it). */
export function setServerTheme(next: ServerTheme): void {
  if (next.mode === server.mode && next.snow === server.snow) return;
  server = next;
  write(THEME_KEY, JSON.stringify(next));
  notify();
}

if (typeof window !== 'undefined') {
  const asked = parseOverride(new URLSearchParams(window.location.search).get('xmas'));
  if (asked) write(OVERRIDE_KEY, asked === 'auto' ? null : asked);
}

const override = (): Override => {
  const v = read(OVERRIDE_KEY);
  return v === 'on' || v === 'off' ? v : null;
};

/** Is it Christmas on this site right now? */
export function useChristmas(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => resolveChristmas(new Date(), override(), server.mode),
    () => false,
  );
}

/** Does the back office let snow fall? (When not, the footer switch is not offered.) */
export function useSnowAllowed(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => server.snow,
    () => false,
  );
}

/** Snow falling for this viewer, and how they switch it. */
export function useSnow(): [boolean, (on: boolean) => void] {
  const allowed = useSnowAllowed();
  const wanted = useSyncExternalStore(
    subscribe,
    () => read(SNOW_KEY) !== 'off',
    () => false,
  );
  return [
    allowed && wanted,
    (next) => {
      write(SNOW_KEY, next ? null : 'off');
      notify();
    },
  ];
}
