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
