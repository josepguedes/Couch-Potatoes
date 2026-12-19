// Draws assets/icon.png and assets/icon-christmas.png (1024 px) from the site's potato:
// `npx electron scripts/make-icon.cjs`.
const { app, BrowserWindow } = require('electron');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const plain = fs.readFileSync(path.join(root, 'public', 'favicon.svg'), 'utf8');
// The Santa-hat drawing lives in TypeScript; Node (>= 22.18) reads it directly.
const xmas = execFileSync(
  'node',
  [
    '--input-type=module',
    '-e',
    `import { CHRISTMAS_VIEWBOX as v, CHRISTMAS_INNER as i } from ${JSON.stringify(
      path.join(root, 'src', 'components', 'potato.ts'),
    )};
    process.stdout.write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + v + '">' + i + '</svg>');`,
  ],
  { encoding: 'utf8' },
);

const page = (svg) => `<!doctype html><body style="margin:0;width:1024px;height:1024px;background:transparent">
<div style="position:absolute;inset:40px;border-radius:200px;background:linear-gradient(145deg,#1b1b26,#0b0b10);
display:flex;align-items:center;justify-content:center">
<div style="width:640px;height:640px">${svg.replace('<svg ', '<svg width="640" height="640" ')}</div></div></body>`;

app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1024, height: 1024, show: false, transparent: true, frame: false,
    webPreferences: { offscreen: false } });
  for (const [file, svg] of [['icon.png', plain], ['icon-christmas.png', xmas]]) {
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(page(svg)));
    await new Promise((r) => setTimeout(r, 500));
    const img = await win.webContents.capturePage({ x: 0, y: 0, width: 1024, height: 1024 });
    fs.writeFileSync(path.join(__dirname, '..', 'assets', file), img.toPNG());
  }
  app.quit();
});
