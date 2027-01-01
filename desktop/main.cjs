/**
 * Couch Potatoes desktop app: the website in its own window, plus the streaming server
 * running on this computer (127.0.0.1:8790, the address the site already looks for).
 */
const { app, BrowserWindow, shell, Menu, ipcMain, nativeImage } = require('electron');
const updater = require('./updater.cjs');
const { serveBundledSite } = require('./site.cjs');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const PORT = 8790;
const ICON = path.join(__dirname, 'assets', 'icon.png');
const ICON_XMAS = path.join(__dirname, 'assets', 'icon-christmas.png');
app.setName('Couch Potatoes Beta');
const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));
const SITE_URL = process.env.COUCH_URL || config.url;
const SITE_ORIGIN = new URL(SITE_URL).origin;
// The app opens straight into the player site, not the brochure page.
const START_URL = new URL('/home', SITE_URL).toString();

let win = null;
let server = null;

function serverEntry() {
  return app.isPackaged
    ? path.join(__dirname, 'server', 'src', 'server.ts')
    : path.join(__dirname, '..', 'streaming-server', 'src', 'server.ts');
}

async function serverAlreadyRunning() {
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/health`, {
      signal: AbortSignal.timeout(1500),
    });
    const body = await res.json();
    return body.name === 'couch-potatoes-streaming';
  } catch {
    return false;
  }
}

async function startServer() {
  // Someone already runs one (e.g. `npm run stream`): use it.
  if (await serverAlreadyRunning()) return;
  launchServer();
}

/** The server's messages go to a file, so a computer where it fails can say why. */
function serverLog() {
  const file = path.join(app.getPath('userData'), 'streaming-server.log');
  try {
    if (fs.statSync(file).size > 1_000_000) fs.rmSync(file);
  } catch {
    // no log yet
  }
  return fs.createWriteStream(file, { flags: 'a' });
}

let restarts = 0;
let quitting = false;

function launchServer() {
  const out = serverLog();
  const note = (msg) => out.write(`${new Date().toISOString()} [app] ${msg}\n`);
  note(`starting ${app.getVersion()} on ${process.platform} ${process.arch}`);
  // Electron's own Node runs the server (it reads the TypeScript directly).
  server = spawn(process.execPath, [serverEntry()], {
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      HOST: '127.0.0.1',
      // Only the site (not any other web page) may talk to the local server.
      ALLOWED_ORIGINS: SITE_ORIGIN,
      PORT: String(PORT),
      DATA_DIR: path.join(app.getPath('userData'), 'streaming'),
    },
    // Piped, not inherited: a Windows window app has no console to write to.
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  server.stdout.pipe(out, { end: false });
  server.stderr.pipe(out, { end: false });
  server.on('error', (err) => note(`could not start: ${err.message}`));
  server.on('exit', (code, signal) => {
    server = null;
    note(`stopped (code ${code}, signal ${signal})`);
    // It crashed: try again a few times.
    if (!quitting && restarts < 3) {
      restarts += 1;
      setTimeout(launchServer, 2000);
    }
  });
}

function stopServer() {
  quitting = true;
  if (server) server.kill('SIGTERM');
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 560,
    backgroundColor: '#0b0b10',
    autoHideMenuBar: true,
    title: 'Couch Potatoes Beta',
    icon: ICON,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });
  // The interface this version shipped with; only an accepted update changes it.
  const window = win;
  serveBundledSite(window.webContents, SITE_ORIGIN, path.join(__dirname, 'site'))
    .catch((err) => console.error('bundled site:', err.message))
    .finally(() => {
      if (!window.isDestroyed()) void window.loadURL(START_URL);
    });
  // Some live sources answer a request that carries an `Origin` (a web page's) with a notice
  // ("Want to continue watching?") in place of the channel; a player app sends none. The stream
  // requests of this window go out as such an app's would. Only the video's own addresses.
  const STREAM = /\.m3u8(\?|$)|\.ts(\?|$)|\/sunshine\/|\/hls\//i;
  win.webContents.session.webRequest.onBeforeSendHeaders(
    { urls: ['http://*/*', 'https://*/*'] },
    (details, callback) => {
      const headers = { ...details.requestHeaders };
      try {
        if (STREAM.test(details.url) && new URL(details.url).origin !== SITE_ORIGIN)
          for (const name of Object.keys(headers))
            if (name.toLowerCase() === 'origin') delete headers[name];
      } catch {
        // An address that does not parse goes out as it is.
      }
      callback({ requestHeaders: headers });
    },
  );
  // The site never needs camera, microphone, location or the like.
  win.webContents.session.setPermissionRequestHandler((_wc, permission, callback) =>
    callback(permission === 'fullscreen' || permission === 'clipboard-sanitized-write'),
  );
  win.webContents.on('will-attach-webview', (event) => event.preventDefault());
  // Pages of the site stay here; any other address opens in the normal browser.
  const BROCHURE = /^\/(about|download|smart-tv|faq|support|contact|privacy|safety|terms)?\/?$/;
  const stay = (url) => {
    try {
      const u = new URL(url);
      // The installed app is sign-in and the films; the website tells the rest.
      return u.origin === SITE_ORIGIN && !BROCHURE.test(u.pathname);
    } catch {
      return false;
    }
  };
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!stay(url)) void shell.openExternal(url);
    return { action: stay(url) ? 'allow' : 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (!stay(url)) {
      event.preventDefault();
      void shell.openExternal(url);
    }
  });
  win.on('closed', () => {
    win = null;
  });
}

/** 1 December to 6 January: the same days the site calls Christmas. */
function inChristmasSeason(d = new Date()) {
  return d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6);
}

/** Dock, taskbar and window icon: the Santa-hat potato while the site is in Christmas mode. */
function applyIcon(christmas) {
  const full = nativeImage.createFromPath(christmas ? ICON_XMAS : ICON);
  if (full.isEmpty()) return;
  if (process.platform === 'darwin') app.dock?.setIcon(full);
  // Windows is fussy about a 1024 px picture as the taskbar icon: give it 256 px.
  else win?.setIcon(full.resize({ width: 256, height: 256, quality: 'best' }));
}
ipcMain.on('couch:christmas', (event, on) => {
  // Only the site's own window may change it.
  if (win && event.sender === win.webContents) applyIcon(on === true);
});

// The streaming server: is it up, and if not, what did it say?
ipcMain.handle('couch:server', async (event) => {
  if (!win || event.sender !== win.webContents) return null;
  const running = await serverAlreadyRunning();
  let tail = '';
  try {
    tail = fs
      .readFileSync(path.join(app.getPath('userData'), 'streaming-server.log'), 'utf8')
      .slice(-16_000);
  } catch {
    // nothing written yet
  }
  const about = `Couch Potatoes ${app.getVersion()} · ${process.platform} ${process.arch} · ${os.release()}`;
  return { running, report: `${about}\n${tail}` };
});

ipcMain.handle('couch:update-state', (event) =>
  win && event.sender === win.webContents ? updater.getState() : { status: 'idle' },
);
ipcMain.on('couch:update-install', (event) => {
  // Only the site's own window may restart the app.
  if (win && event.sender === win.webContents) updater.install();
});

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.whenReady().then(async () => {
    // Windows: no "Edit / View / Window" bar over the site. The Mac keeps its system menu,
    // which it needs for the app name and for copy and paste.
    if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
    else
      Menu.setApplicationMenu(
        Menu.buildFromTemplate([
          { role: 'appMenu' },
          { role: 'editMenu' },
          { role: 'viewMenu' },
          { role: 'windowMenu' },
        ]),
      );
    if (process.platform === 'darwin') app.dock?.setIcon(ICON);
    // Not waited for: on Windows finding the port free takes seconds. The site asks again.
    void startServer();
    createWindow();
    // The window opens with the right icon straight away, before the site says so.
    if (process.platform !== 'darwin' && inChristmasSeason()) applyIcon(true);
    updater.start((state) => win?.webContents.send('couch:update', state));
    app.on('activate', () => {
      if (!BrowserWindow.getAllWindows().length) createWindow();
    });
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', stopServer);
}
