import { inDesktopApp } from '@/lib/desktop';

const WAITING_KEY = 'cp.email.waiting';
const PARAM = 'verified';
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * Where the link in the email lands. The mark in the address lets the page it opens say the email
 * is verified. From the desktop app it opens in the browser, so it lands on the front page.
 */
export function emailRedirect(next: string): string {
  const url = new URL(inDesktopApp ? '/' : next, window.location.origin);
  url.searchParams.set(PARAM, '1');
  return url.toString();
}

/** Remember that this device is waiting for a link, so it can celebrate when it gets in. */
export function awaitEmail(email: string) {
  try {
    localStorage.setItem(
      WAITING_KEY,
      JSON.stringify({ email: email.toLowerCase(), at: Date.now() }),
    );
  } catch {
    /* storage blocked: only the animation is lost */
  }
}

export function isAwaited(email: string): boolean {
  try {
    const saved = JSON.parse(localStorage.getItem(WAITING_KEY) ?? 'null') as {
      email: string;
      at: number;
    } | null;
    return saved?.email === email.toLowerCase() && Date.now() - saved.at < MAX_AGE_MS;
  } catch {
    return false;
  }
}

export const openedFromEmail = () => new URLSearchParams(window.location.search).has(PARAM);

export function clearEmailWait() {
  try {
    localStorage.removeItem(WAITING_KEY);
  } catch {
    /* nothing to clear */
  }
  const url = new URL(window.location.href);
  if (!url.searchParams.has(PARAM)) return;
  url.searchParams.delete(PARAM);
  window.history.replaceState(window.history.state, '', url);
}
