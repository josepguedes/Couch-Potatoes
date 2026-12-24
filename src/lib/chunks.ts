/**
 * The site is downloaded in pieces, one for each page. When a new version comes out while it is
 * open, the pieces of the old one are gone from the server: the page is opened again, once, and
 * comes back with the new version at the same address.
 */
const KEY = 'cp.reloadedAt';
const AGAIN_MS = 30_000;

export const isMissingPiece = (err: unknown): boolean =>
  /dynamically imported module|importing a module script failed|module script|mime type|preload css/i.test(
    String((err as Error)?.message ?? err),
  );

/** Opens the page again with the latest version; false when that was just tried, or offline. */
export function openLatest(): boolean {
  if (navigator.onLine === false) return false;
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < AGAIN_MS) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    return false; // can't tell whether it was tried: never risk reloading for ever
  }
  void forgetPieces().finally(() => window.location.reload());
  return true;
}

/** Copies kept by the service worker, in case a wrong one is among them. */
async function forgetPieces(): Promise<void> {
  if (!('caches' in window)) return;
  try {
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const req of await cache.keys())
        if (new URL(req.url).pathname.startsWith('/assets/')) await cache.delete(req);
    }
  } catch {
    // without them it is only slower
  }
}

/** For `lazy()`: tries twice, then opens the latest version of the site. */
export function piece<T>(load: () => Promise<T>): () => Promise<T> {
  return async () => {
    try {
      return await load();
    } catch {
      await new Promise((r) => setTimeout(r, 500));
      try {
        return await load();
      } catch (err) {
        if (openLatest()) return new Promise<T>(() => {}); // the page is on its way out
        throw err;
      }
    }
  };
}

/** Asked at most this often whether a new version is out. */
const CHECK_MS = 5 * 60_000;

/** The file a version of the site starts from: its name changes with every version. */
export const entryOf = (html: string): string | null =>
  /\/assets\/index-[\w-]+\.js/.exec(html)?.[0] ?? null;

/** Nothing would be lost by opening the page again: no film, no text being written, no window. */
const idle = () =>
  !document.querySelector('video, dialog[open]') &&
  !document.activeElement?.matches('input, textarea, select, [contenteditable]') &&
  ![...document.querySelectorAll('input, textarea')].some(
    (el) =>
      (el as HTMLInputElement).value !== (el as HTMLInputElement).defaultValue &&
      (el as HTMLInputElement).type !== 'hidden',
  );

/**
 * Coming back to a page left open since before an update: it is opened again with the new
 * version at that moment, before it asks for a piece that is gone.
 */
export function watchForUpdate(): void {
  const mine = entryOf(document.documentElement.innerHTML);
  if (!mine) return;
  let checked = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || Date.now() - checked < CHECK_MS) return;
    checked = Date.now();
    void fetch('/', { cache: 'no-store' })
      .then((res) => (res.ok ? res.text() : ''))
      .then((html) => {
        const latest = entryOf(html);
        if (latest && latest !== mine && document.visibilityState === 'visible' && idle())
          openLatest();
      })
      .catch(() => {});
  });
}
