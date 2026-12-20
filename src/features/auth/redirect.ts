/**
 * Sanitise a `?next=` value so it can only point inside this app.
 * Rejects absolute URLs, protocol-relative `//host`, backslashes and control
 * characters (browsers strip tabs/newlines, turning `/\t/evil` into `//evil`).
 */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith('/')) return '/home';
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\\]/.test(next) || next.startsWith('//')) return '/home';
  return next;
}

export function loginPath(from: string): string {
  const next = safeNext(from);
  return next === '/home' ? '/login' : `/login?next=${encodeURIComponent(next)}`;
}

/**
 * Where to go after signing in. A page the person was heading for (`?next=`) wins; otherwise the
 * website sends them back to the front page (now showing their avatar), and the desktop app
 * opens straight into the player site.
 */
export function afterLoginPath(raw: string | null | undefined, inApp: boolean): string {
  const next = safeNext(raw);
  if (raw && next !== '/home') return next;
  return inApp ? '/home' : '/';
}
