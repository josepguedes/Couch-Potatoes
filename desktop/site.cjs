/**
 * The interface ships inside the app, so it only changes when the person accepts an update.
 * The address stays the site's (same sign-in, same data): requests for its pages and files are
 * answered from the copy in the app, while /api stays online. Without a copy (running from
 * the source) the live site is shown.
 */
const fs = require('node:fs');
const path = require('node:path');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};
// Same rule the site is served with (vercel.json).
const CSP =
  "script-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";
// Measures the internet connection, so it must really come from the internet.
const ONLINE = /^\/(api\/|speedtest\.bin$)/;

/** The bundled file for this path, the start page for a route, or null if there is none. */
function localFile(dir, pathname) {
  let name;
  try {
    name = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const file = path.join(dir, name);
  if (!file.startsWith(dir + path.sep)) return path.join(dir, 'index.html');
  if (path.extname(file)) return fs.existsSync(file) ? file : null;
  return path.join(dir, 'index.html');
}

/** Call before the first page is loaded. */
async function serveBundledSite(webContents, origin, dir) {
  if (!fs.existsSync(path.join(dir, 'index.html'))) return false;
  const cdp = webContents.debugger;
  cdp.attach('1.3');
  cdp.on('message', (_event, method, params) => {
    if (method !== 'Fetch.requestPaused') return;
    const { requestId, request } = params;
    const url = new URL(request.url);
    const answer = (command, args) => cdp.sendCommand(command, args).catch(() => {});
    if (url.origin !== origin || request.method !== 'GET' || ONLINE.test(url.pathname))
      return void answer('Fetch.continueRequest', { requestId });
    const file = localFile(dir, url.pathname);
    let body = '';
    try {
      if (file) body = fs.readFileSync(file).toString('base64');
    } catch {
      // unreadable: treated as missing
    }
    const type = (file && TYPES[path.extname(file)]) || 'application/octet-stream';
    void answer('Fetch.fulfillRequest', {
      requestId,
      responseCode: body ? 200 : 404,
      responseHeaders: [
        { name: 'Content-Type', value: type },
        { name: 'Cache-Control', value: 'no-store' },
        { name: 'X-Content-Type-Options', value: 'nosniff' },
        { name: 'Content-Security-Policy', value: CSP },
      ],
      body,
    });
  });
  await cdp.sendCommand('Fetch.enable', { patterns: [{ urlPattern: `${origin}/*` }] });
  return true;
}

module.exports = { serveBundledSite, localFile };
