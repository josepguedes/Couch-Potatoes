/**
 * Couch Potatoes desktop app: the website in its own window, plus the streaming server
 * running on this computer (127.0.0.1:8790, the address the site already looks for).
 */
const { app, BrowserWindow, shell, Menu, ipcMain, nativeImage, dialog } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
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
    stdio: 'inherit',
  });
  server.on('exit', () => {
    server = null;
  });
}

function stopServer() {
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
  win.loadURL(START_URL);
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

// ── Updates: the site itself updates by itself; this tells people when a new app is out ──
const RELEASES_API = 'https://api.github.com/repos/josepguedes/Couch-Potatoes/releases/latest';
const RELEASES_PAGE = 'https://github.com/josepguedes/Couch-Potatoes/releases/latest';
const REMIND_AFTER_MS = 24 * 60 * 60 * 1000;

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

async function checkForUpdate() {
  try {
    const res = await fetch(RELEASES_API, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'CouchPotatoesDesktop' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return;
    const latest = (await res.json()).tag_name;
    if (!latest || !isNewer(latest, app.getVersion())) return;
    // Ask at most once a day about the same version.
    const memo = path.join(app.getPath('userData'), 'update-prompt.json');
    try {
      const last = JSON.parse(fs.readFileSync(memo, 'utf8'));
      if (last.tag === latest && Date.now() - last.at < REMIND_AFTER_MS) return;
    } catch {
      // first time
    }
    fs.writeFileSync(memo, JSON.stringify({ tag: latest, at: Date.now() }));
    const pt = app.getLocale().toLowerCase().startsWith('pt');
    const { response } = await dialog.showMessageBox(win ?? undefined, {
      type: 'info',
      buttons: pt ? ['Descarregar', 'Mais tarde'] : ['Download', 'Later'],
      defaultId: 0,
      cancelId: 1,
      title: 'Couch Potatoes',
      message: pt ? 'Há uma versão nova da app' : 'A new version of the app is available',
      detail: pt
        ? 'O site já está sempre atualizado. Descarrega a app nova e instala-a por cima da antiga.'
        : 'The site is always up to date. Download the new app and install it over the old one.',
    });
    if (response === 0) void shell.openExternal(RELEASES_PAGE);
  } catch {
    // offline or rate-limited: try again next launch
  }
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
    await startServer();
    createWindow();
    // The window opens with the right icon straight away, before the site says so.
    if (process.platform !== 'darwin' && inChristmasSeason()) applyIcon(true);
    setTimeout(() => void checkForUpdate(), 5000);
    app.on('activate', () => {
      if (!BrowserWindow.getAllWindows().length) createWindow();
    });
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', stopServer);
}
