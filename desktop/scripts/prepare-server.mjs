// Copies the streaming server (source + production dependencies only) into build/server,
// which electron-builder puts inside the installer. Run on the OS you are building for:
// ffmpeg-static downloads the ffmpeg of the computer it is installed on.
import { cpSync, rmSync, mkdirSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const from = path.join(root, '..', 'streaming-server');
const to = path.join(root, 'server');

rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
cpSync(path.join(from, 'src'), path.join(to, 'src'), { recursive: true });
for (const f of ['package.json', 'package-lock.json']) cpSync(path.join(from, f), path.join(to, f));
execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['ci', '--omit=dev'], {
  cwd: to,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
// Leave out what is never run: type files, source maps, docs, and native binaries made for
// other systems (they were more than a tenth of the installer).
const keep = `${process.platform}-${process.arch}`;
function prune(dir) {
  const inPrebuilds = path.basename(dir) === 'prebuilds';
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const other = inPrebuilds && !entry.name.startsWith(keep);
      if (other || /^(test|tests|__tests__|docs|example|examples|\.github)$/.test(entry.name))
        rmSync(full, { recursive: true, force: true });
      else prune(full);
    } else if (/\.(map|d\.ts|d\.cts|d\.mts|md|markdown)$/i.test(entry.name)) {
      rmSync(full, { force: true });
    }
  }
}
prune(path.join(to, 'node_modules'));
console.log('server ready in', to);
