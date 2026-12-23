/** The hour (UTC) the server refreshes the addons every day: keep in step with vercel.json. */
export const REFRESH_HOUR_UTC = 4;

/** When the next daily refresh runs, after `now`. */
export function nextRefreshAt(now: number): number {
  const d = new Date(now);
  const at = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), REFRESH_HOUR_UTC);
  return at > now ? at : at + 24 * 3600_000;
}

/** "3 h 12 min", "12 min" or "< 1 min". */
export function formatRemaining(ms: number): string {
  const minutes = Math.max(0, Math.ceil(ms / 60_000));
  if (minutes < 1) return '< 1 min';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
}
