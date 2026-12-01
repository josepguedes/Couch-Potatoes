/**
 * "Stay signed in" policy. Supabase already keeps the session in localStorage and refreshes its
 * token, so a returning visitor is signed in without typing anything. On top of that we expire
 * the login after 7 days (counted from when they actually typed their password), and honour the
 * "remember me" box: unticked means the login ends when the browser is closed.
 */
export const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const STARTED_KEY = 'cp.session.startedAt';
const TEMPORARY_KEY = 'cp.session.temporary'; // in localStorage: "this login is browser-session only"
const ALIVE_KEY = 'cp.session.alive'; // in sessionStorage: set while this browser session lives

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback; // storage can be blocked (private mode)
  }
}

/** Pure, so it can be tested: should this stored login be dropped? */
export function isSessionExpired(
  startedAt: number | null,
  temporary: boolean,
  alive: boolean,
  now: number,
): boolean {
  if (startedAt !== null && now - startedAt > SESSION_MAX_AGE_MS) return true;
  return temporary && !alive;
}

/** Call right after a successful sign-in or sign-up. */
export function markSignedIn(remember: boolean, now = Date.now()) {
  safe(() => {
    localStorage.setItem(STARTED_KEY, String(now));
    if (remember) localStorage.removeItem(TEMPORARY_KEY);
    else localStorage.setItem(TEMPORARY_KEY, '1');
    sessionStorage.setItem(ALIVE_KEY, '1');
  }, undefined);
}

export function clearSignedIn() {
  safe(() => {
    localStorage.removeItem(STARTED_KEY);
    localStorage.removeItem(TEMPORARY_KEY);
    sessionStorage.removeItem(ALIVE_KEY);
  }, undefined);
}

/** True when a stored session has outlived its welcome. A session with no stamp gets one now. */
export function storedSessionExpired(now = Date.now()): boolean {
  return safe(() => {
    const raw = localStorage.getItem(STARTED_KEY);
    if (raw === null) {
      // Signed in some other way (magic link, or before this feature): start the clock now.
      localStorage.setItem(STARTED_KEY, String(now));
      sessionStorage.setItem(ALIVE_KEY, '1');
      return false;
    }
    const startedAt = Number(raw);
    return isSessionExpired(
      Number.isFinite(startedAt) ? startedAt : null,
      localStorage.getItem(TEMPORARY_KEY) === '1',
      sessionStorage.getItem(ALIVE_KEY) === '1',
      now,
    );
  }, false);
}
