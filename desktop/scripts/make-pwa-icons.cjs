// Draws the phone-app icons into public/icons/ from the site's potato:
// `npx electron scripts/make-pwa-icons.cjs` (from desktop/).
//   icon-192.png, icon-512.png   rounded, for the install prompt (Android) and the manifest
//   icon-maskable-512.png        full bleed, the potato inside the safe zone (Android masks it)
//   apple-touch-icon.png (180)   full bleed (iOS rounds the corners itself)
//   ../resources/icon-only.png   1024 px source of the Android and iPhone app icons
//                                (`npx @capacitor/assets generate` makes every size from it)
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const out = path.join(root, 'public', 'icons');
const potato = fs.readFileSync(path.join(root, 'public', 'favicon.svg'), 'utf8');

const bg = 'linear-gradient(145deg,#1b1b26,#0b0b10)';
/** `inset`/`radius`: the dark tile in the 1024 px canvas; `size`: the potato inside it. */
const page = ({
  inset,
  radius,
  size,
}) => `<!doctype html><body style="margin:0;width:1024px;height:1024px;background:transparent">
<div style="position:absolute;inset:${inset}px;border-radius:${radius}px;background:${bg};
display:flex;align-items:center;justify-content:center">
<div style="width:${size}px;height:${size}px">${potato.replace('<svg ', `<svg width="${size}" height="${size}" `)}</div></div></body>`;

const looks = {
  rounded: { inset: 40, radius: 200, size: 640 },
  // Android keeps the middle 80 % of a maskable icon: the potato stays well inside it.
  bleed: { inset: 0, radius: 0, size: 560 },
};
const files = [
  ['icon-192.png', 'rounded', 192],
  ['icon-512.png', 'rounded', 512],
  ['icon-maskable-512.png', 'bleed', 512],
  ['apple-touch-icon.png', 'bleed', 180],
  [path.join('..', '..', 'resources', 'icon-only.png'), 'bleed', 1024],
];

app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  fs.mkdirSync(out, { recursive: true });
  fs.mkdirSync(path.join(root, 'resources'), { recursive: true });
  const win = new BrowserWindow({
    width: 1024,
    height: 1024,
    show: false,
    transparent: true,
    frame: false,
    webPreferences: { offscreen: false },
  });
  for (const look of Object.keys(looks)) {
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(page(looks[look])));
    await new Promise((r) => setTimeout(r, 500));
    const img = await win.webContents.capturePage({ x: 0, y: 0, width: 1024, height: 1024 });
    for (const [file, l, px] of files)
      if (l === look)
        fs.writeFileSync(
          path.join(out, file),
          img.resize({ width: px, height: px, quality: 'best' }).toPNG(),
        );
  }
  app.quit();
});
