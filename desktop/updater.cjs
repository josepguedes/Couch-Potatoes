/**
 * In-app updates. The site itself updates by itself (the app only shows it); this brings the
 * app's own shell up to date: it checks the latest GitHub release and only tells the person.
 * Nothing is downloaded until they press "Update"; then it downloads, checks the file, swaps it
 * in and reopens the app.
 *
 *   Mac:     the new .app is staged next to the old one, then swapped in after this one quits.
 *   Windows: the installer runs silently after this one quits and reopens the app.
 * Nothing here needs a paid code-signing certificate: files fetched by the app itself carry no
 * "downloaded from the internet" mark, so the system shows no warning for them.
 */
const { app, shell } = require('electron');
const { spawn, execFile } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
const { Readable, Transform } = require('node:stream');
const { promisify } = require('node:util');

const run = promisify(execFile);

const REPO = 'josepguedes/Couch-Potatoes';
const API = `https://api.github.com/repos/${REPO}/releases/latest`;
const PAGE = `https://github.com/${REPO}/releases/latest`;
const CHECK_EVERY_MS = 4 * 60 * 60 * 1000;

/** `desktop-v0.1.7` or `0.1.7` → [0, 1, 7] */
const versionParts = (v) =>
  String(v)
    .replace(/^\D*/, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);

function isNewer(latest, current) {
  const a = versionParts(latest);
  const b = versionParts(current);
  for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  return false;
}

/** The installer of this release that suits this computer, or null (e.g. Linux). */
function assetName() {
  if (process.platform === 'darwin')
    return `Couch-Potatoes-mac-${process.arch === 'arm64' ? 'arm64' : 'x64'}.dmg`;
  if (process.platform === 'win32' && process.arch !== 'ia32')
    return 'Couch-Potatoes-windows-x64.exe';
  return null;
}

/** Where the running Mac app lives, e.g. /Applications/Couch Potatoes Beta.app */
const macAppPath = () => path.resolve(app.getPath('exe'), '..', '..', '..');

let state = { status: 'idle' };
let emit = () => {};
let timer = null;
let busy = false;

function setState(next) {
  state = next;
  emit(state);
}

const updateDir = () => path.join(app.getPath('userData'), 'update');

const PARTS = 6;

/** Where GitHub's own redirect points: a signed, short-lived address that accepts ranges. */
async function resolveUrl(url) {
  const res = await fetch(url, {
    redirect: 'manual',
    headers: { 'User-Agent': 'CouchPotatoesDesktop' },
    signal: AbortSignal.timeout(15_000),
  });
  const next = res.headers.get('location');
  await res.body?.cancel().catch(() => {});
  return next ? new URL(next, url).toString() : url;
}

/** Downloads in PARTS pieces at once (much faster than one stream), straight into the file. */
async function downloadParts(url, file, size, onBytes) {
  const handle = await fs.promises.open(file, 'w');
  try {
    await handle.truncate(size);
    const step = Math.ceil(size / PARTS);
    await Promise.all(
      Array.from({ length: PARTS }, async (_, i) => {
        const start = i * step;
        const end = Math.min(size, start + step) - 1;
        if (start > end) return;
        const res = await fetch(url, {
          headers: { 'User-Agent': 'CouchPotatoesDesktop', Range: `bytes=${start}-${end}` },
          signal: AbortSignal.timeout(20 * 60 * 1000),
        });
        if (res.status !== 206 || !res.body) throw new Error('ranges not supported');
        let at = start;
        for await (const chunk of Readable.fromWeb(res.body)) {
          await handle.write(chunk, 0, chunk.length, at);
          at += chunk.length;
          onBytes(chunk.length);
        }
        if (at !== end + 1) throw new Error('download is incomplete');
      }),
    );
  } finally {
    await handle.close();
  }
}

async function hashFile(file) {
  const hash = crypto.createHash('sha256');
  await pipeline(fs.createReadStream(file), hash);
  return hash.digest('hex');
}

async function download(asset, version) {
  const dir = updateDir();
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, asset.name);

  const total = asset.size || 0;
  let got = 0;
  let shown = -1;
  const onBytes = (n) => {
    got += n;
    const percent = total ? Math.min(99, Math.floor((got / total) * 100)) : 0;
    if (percent !== shown) {
      shown = percent;
      setState({ status: 'downloading', version, percent, required, chosen: true });
    }
  };

  let done = false;
  if (total > 0) {
    try {
      await downloadParts(await resolveUrl(asset.browser_download_url), file, total, onBytes);
      done = true;
    } catch (err) {
      console.error('update (parallel):', err instanceof Error ? err.message : err);
      got = 0;
      shown = -1;
    }
  }
  if (!done) {
    // Plain single download, in case the fast way isn't possible.
    const res = await fetch(asset.browser_download_url, {
      headers: { 'User-Agent': 'CouchPotatoesDesktop' },
      signal: AbortSignal.timeout(20 * 60 * 1000),
    });
    if (!res.ok || !res.body) throw new Error(`download failed: ${res.status}`);
    const counter = new Transform({
      transform(chunk, _enc, cb) {
        onBytes(chunk.length);
        cb(null, chunk);
      },
    });
    await pipeline(Readable.fromWeb(res.body), counter, fs.createWriteStream(file));
  }

  // The file must be the one GitHub says it is.
  if (asset.size && fs.statSync(file).size !== asset.size)
    throw new Error('download is incomplete');
  const expected = /^sha256:([0-9a-f]{64})$/i.exec(asset.digest ?? '')?.[1];
  if (expected && (await hashFile(file)) !== expected.toLowerCase())
    throw new Error('download does not match its checksum');
  return file;
}

/** Mac: unpack the new app beside the old one, so the swap later is instant. */
async function stageMac(dmg) {
  const target = macAppPath();
  if (!target.endsWith('.app')) throw new Error('not running from an .app');
  fs.accessSync(path.dirname(target), fs.constants.W_OK); // e.g. /Applications for this user
  const staged = `${target}.update`;
  fs.rmSync(staged, { recursive: true, force: true });
  const mount = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-update-'));
  await run('hdiutil', ['attach', '-nobrowse', '-readonly', '-quiet', '-mountpoint', mount, dmg]);
  try {
    const bundle = fs.readdirSync(mount).find((n) => n.endsWith('.app'));
    if (!bundle) throw new Error('no app in the disk image');
    await run('ditto', [path.join(mount, bundle), staged]);
  } finally {
    await run('hdiutil', ['detach', '-force', '-quiet', mount]).catch(() => {});
    fs.rmSync(mount, { recursive: true, force: true });
  }
  return { target, staged };
}

let prepared = null;
let pending = null;
let required = false;

async function check() {
  if (busy) return;
  const name = assetName();
  if (!name || !app.isPackaged) return; // nothing to replace when running from the source
  busy = true;
  try {
    const res = await fetch(API, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'CouchPotatoesDesktop' },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return;
    const release = await res.json();
    const version = String(release.tag_name ?? '').replace(/^\D*/, '');
    if (!version || !isNewer(version, app.getVersion())) return;
    if (state.status === 'downloading' || state.status === 'ready') return;

    const asset = (release.assets ?? []).find((a) => a.name === name);
    if (!asset) return setState({ status: 'manual', version });
    pending = { asset, version };
    // This version's own release is gone (only the 2 newest are kept): it can't be kept any
    // longer, so it updates by itself. Otherwise the person decides when.
    if (await currentIsRetired()) {
      required = true;
      return void setImmediate(() => void begin());
    }
    setState({ status: 'available', version });
  } catch (err) {
    console.error('update:', err instanceof Error ? err.message : err);
  } finally {
    busy = false;
  }
}

/** True only when GitHub says this exact version's release no longer exists (not on errors). */
async function currentIsRetired() {
  try {
    const res = await fetch(
      `https://api.github.com/repos/${REPO}/releases/tags/desktop-v${app.getVersion()}`,
      {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'CouchPotatoesDesktop' },
        signal: AbortSignal.timeout(10_000),
      },
    );
    return res.status === 404;
  } catch {
    return false;
  }
}

/** The person pressed "Update": download, check, then restart into the new version. */
async function begin() {
  if (!pending || busy) return;
  busy = true;
  const { asset, version } = pending;
  try {
    setState({ status: 'downloading', version, percent: 0, required, chosen: true });
    const file = await download(asset, version);
    if (process.platform === 'darwin') prepared = await stageMac(file);
    else prepared = { installer: file };
    setState({ status: 'ready', version, required, chosen: true });
    busy = false;
    install();
  } catch (err) {
    console.error('update:', err instanceof Error ? err.message : err);
    // Couldn't do it by itself (offline, no write access…): the viewer can still get it by hand.
    setState({ status: 'manual', version });
  } finally {
    busy = false;
  }
}

/** Swaps the new version in after this app has quit, and opens it. */
function install() {
  if (state.status === 'available') return void begin();
  if (state.status === 'manual') return void shell.openExternal(PAGE);
  if (state.status !== 'ready' || !prepared) return;
  const dir = updateDir();
  const pid = process.pid;
  if (process.platform === 'darwin') {
    const script = path.join(dir, 'apply.sh');
    fs.writeFileSync(
      script,
      [
        '#!/bin/sh',
        'TARGET="$1"; NEW="$2"; PID="$3"',
        // The new copy opens only once this one has really quit (one copy at a time).
        'while kill -0 "$PID" 2>/dev/null; do sleep 0.3; done',
        'rm -rf "$TARGET.old"',
        'if mv "$TARGET" "$TARGET.old" && mv "$NEW" "$TARGET"; then',
        '  rm -rf "$TARGET.old"',
        'else',
        '  [ -d "$TARGET.old" ] && [ ! -d "$TARGET" ] && mv "$TARGET.old" "$TARGET"',
        'fi',
        'xattr -cr "$TARGET" 2>/dev/null',
        'open "$TARGET"',
      ].join('\n'),
      { mode: 0o755 },
    );
    spawn('/bin/sh', [script, prepared.target, prepared.staged, String(pid)], {
      detached: true,
      stdio: 'ignore',
    }).unref();
  } else {
    const script = path.join(dir, 'apply.cmd');
    fs.writeFileSync(
      script,
      [
        '@echo off',
        // A few seconds for this app to finish closing, then a silent install that reopens it.
        'ping -n 4 127.0.0.1 >nul',
        `"${prepared.installer}" /S --force-run`,
      ].join('\r\n'),
    );
    spawn('cmd.exe', ['/c', script], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    }).unref();
  }
  app.quit();
}

/** `onState` hears every change (and is how the site's window learns about them). */
function start(onState) {
  emit = onState;
  setTimeout(() => void check(), 1500);
  timer = setInterval(() => void check(), CHECK_EVERY_MS);
  timer.unref?.();
}

module.exports = { start, install, getState: () => state, isNewer, assetName };
