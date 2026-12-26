// Couch Potatoes service worker: makes the site installable and keeps the app shell
// available offline. The film and series lists are kept too, so a section opens at once and is
// brought up to date behind. It never touches the rest of the API, the streaming server or media.
const VERSION = 'cp-shell-v1';
const LISTS = 'cp-lists-v1';
/** Subtitles translated in the player (src/features/player/translate.ts). */
const TRANSLATIONS = 'cp-translations-v2';
/** Kept lists newer than FRESH are enough; older than OLD, the network is asked first. */
const FRESH_MS = 10 * 60 * 1000;
const OLD_MS = 12 * 60 * 60 * 1000;
const MAX_LISTS = 250;

async function getList(event) {
  const cache = await caches.open(LISTS);
  const hit = await cache.match(event.request);
  const age = hit ? Date.now() - Date.parse(hit.headers.get('date') ?? '') : Infinity;
  if (age < FRESH_MS) return hit;
  const fresh = fetch(event.request).then(async (res) => {
    if (res.ok) {
      const copy = res.clone();
      event.waitUntil(
        cache
          .put(event.request, copy)
          .then(() => cache.keys())
          .then((keys) =>
            Promise.all(
              keys.slice(0, Math.max(0, keys.length - MAX_LISTS)).map((k) => cache.delete(k)),
            ),
          )
          .catch(() => {}),
      );
    }
    return res;
  });
  if (age < OLD_MS) {
    event.waitUntil(fresh.catch(() => {}));
    return hit;
  }
  return fresh.catch((err) => {
    if (hit) return hit;
    throw err;
  });
}

/** A piece of the site that no longer exists may be answered with a page: that is not a copy to keep. */
const isPiece = (res) => res.ok && !/text\/html/.test(res.headers.get('content-type') ?? '');

/**
 * A page opened before an update asks for a piece that is gone. Given this in its place, it opens
 * itself again with the new version (once: the time is shared with src/lib/chunks.ts) instead of
 * showing an error. This also reaches pages older than that file.
 */
const reopen = (missing) =>
  new Response(
    `const last = Number(sessionStorage.getItem('cp.reloadedAt') ?? 0);
if (Date.now() - last < 30000) throw new Error('Failed to fetch dynamically imported module: ${missing}');
sessionStorage.setItem('cp.reloadedAt', String(Date.now()));
location.reload();
await new Promise(() => {});`,
    { headers: { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' } },
  );

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => ![VERSION, LISTS, TRANSLATIONS].includes(k))
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/api/tmdb') {
    event.respondWith(getList(event));
    return;
  }
  if (url.pathname.startsWith('/api/')) return;
  // The television's page is not the app: it must never become its saved shell.
  if (/^\/tv(-\w+)?(\.\w+)?$/.test(url.pathname)) return;

  // Pages: the network first (always the latest), the saved shell when offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          void caches.open(VERSION).then((c) => c.put('/index.html', copy));
          return res;
        })
        .catch(() => caches.match('/index.html').then((r) => r ?? Response.error())),
    );
    return;
  }

  // Built files carry a hash in their name (the video converter, a version in its address), so
  // a saved copy never goes stale.
  if (
    /^\/(assets|icons)\//.test(url.pathname) ||
    (/^\/ffmpeg\//.test(url.pathname) && url.search)
  ) {
    event.respondWith(
      caches.match(req).then((hit) =>
        hit && isPiece(hit)
          ? hit
          : fetch(req).then((res) => {
              if (isPiece(res)) {
                const copy = res.clone();
                void caches.open(VERSION).then((c) => c.put(req, copy));
              }
              const gone = res.status === 404 || (res.ok && !isPiece(res));
              return gone &&
                req.destination === 'script' &&
                /^\/assets\/[\w.-]+\.js$/.test(url.pathname)
                ? reopen(url.pathname)
                : res;
            }),
      ),
    );
  }
});
