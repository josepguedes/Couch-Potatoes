/** Release dates: is a title out yet, and how to show the date. */
import type { Language } from '@/lib/database.types';

/** Local YYYY-MM-DD for `d` (TMDB dates have no time zone). */
export function isoDay(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Tomorrow, as TMDB's `…date.gte` filter wants it. */
export function tomorrow(now = new Date()): string {
  const d = new Date(now);
  d.setDate(d.getDate() + 1);
  return isoDay(d);
}

/** True when the date is known and still ahead (titles with no date count as out). */
export function isUnreleased(date: string | null | undefined, now = new Date()): boolean {
  return Boolean(date) && date! > isoDay(now);
}

/** "12 Dec 2026" / "12 dez. 2026" (the year only when it isn't this year). */
export function formatRelease(date: string, lang: Language, now = new Date()): string {
  const [y, m, d] = date.split('-').map(Number);
  if (!y || !m || !d) return date;
  const value = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat(lang === 'pt' ? 'pt-PT' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    ...(y !== now.getFullYear() ? { year: 'numeric' } : {}),
  }).format(value);
}

/** Time left until local midnight of the release day (TMDB dates have no time). */
export function timeUntil(date: string, now = new Date()) {
  const [y, m, d] = date.split('-').map(Number);
  const ms = Math.max(0, new Date(y!, (m ?? 1) - 1, d ?? 1).getTime() - now.getTime());
  const s = Math.floor(ms / 1000);
  return {
    days: Math.floor(s / 86400),
    hours: Math.floor((s % 86400) / 3600),
    minutes: Math.floor((s % 3600) / 60),
    seconds: s % 60,
    done: ms === 0,
  };
}
