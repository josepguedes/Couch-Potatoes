/**
 * "Stay signed in" policy. Supabase keeps the session in localStorage and refreshes its token,
 * so a returning visitor (or the desktop app) is signed in without typing anything. The login
 * lasts until the person signs out, or 3 months after they actually typed their password (on a
 * television, only until they sign out).
 */
export const SESSION_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;

import { inTvApp } from '@/lib/desktop';

const STARTED_KEY = 'cp.session.startedAt';

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback; // storage can be blocked (private mode)
  }
}

/** Pure, so it can be tested: should this stored login be dropped? */
export function isSessionExpired(startedAt: number | null, now: number): boolean {
  return startedAt !== null && now - startedAt > SESSION_MAX_AGE_MS;
}

/** Call right after a successful sign-in or sign-up. */
export function markSignedIn(now = Date.now()) {
  safe(() => localStorage.setItem(STARTED_KEY, String(now)), undefined);
}

export function clearSignedIn() {
  safe(() => {
    localStorage.removeItem(STARTED_KEY);
    // Left by the old "remember me" option.
    localStorage.removeItem('cp.session.temporary');
    sessionStorage.removeItem('cp.session.alive');
  }, undefined);
}

/** True when a stored session has outlived its 3 months. A session with no stamp gets one now. */
export function storedSessionExpired(now = Date.now()): boolean {
  // A television stays signed in until someone signs out there.
  if (inTvApp) return false;
  return safe(() => {
    const raw = localStorage.getItem(STARTED_KEY);
    if (raw === null) {
      // Signed in some other way (magic link, or before this feature): start the clock now.
      localStorage.setItem(STARTED_KEY, String(now));
      return false;
    }
    const startedAt = Number(raw);
    return isSessionExpired(Number.isFinite(startedAt) ? startedAt : null, now);
  }, false);
}
