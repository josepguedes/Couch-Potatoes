/** How often the addons are read again: keep in step with the `crons` in vercel.json. */
export const REFRESH_EVERY = 12 * 3600_000;

/** When the addons were last read: the oldest of them, or this device's own last check. */
export function lastRefresh(addons: { updated_at: string }[], checkedHere = 0): number {
  const oldest = Math.min(...addons.map((a) => Date.parse(a.updated_at) || 0));
  return Math.max(Number.isFinite(oldest) ? oldest : 0, checkedHere);
}

/** "3 h 12 min", "12 min" or "< 1 min". */
export function formatRemaining(ms: number): string {
  const minutes = Math.max(0, Math.ceil(ms / 60_000));
  if (minutes < 1) return '< 1 min';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
}
