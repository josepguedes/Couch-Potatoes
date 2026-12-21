/**
 * Our own limit on the sign-in forms: 10 tries, then a 1 minute wait. It survives a reload.
 * (Supabase has its own limits on the server, set in its dashboard.)
 */
export const MAX_ATTEMPTS = 10;
export const LOCK_MS = 60_000;

export type Attempts = { count: number; lockedUntil: number };

export const NO_ATTEMPTS: Attempts = { count: 0, lockedUntil: 0 };

/** Counts one try; the 10th starts the wait. A finished wait starts from zero again. */
export function addAttempt(a: Attempts, now: number): Attempts {
  const base = a.lockedUntil && a.lockedUntil <= now ? NO_ATTEMPTS : a;
  const count = base.count + 1;
  return { count, lockedUntil: count >= MAX_ATTEMPTS ? now + LOCK_MS : 0 };
}

export const secondsLeft = (a: Attempts, now: number) =>
  Math.max(0, Math.ceil((a.lockedUntil - now) / 1000));
