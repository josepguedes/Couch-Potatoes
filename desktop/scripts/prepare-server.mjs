// Copies the streaming server (source + production dependencies only) into build/server,
// which electron-builder puts inside the installer. Run on the OS you are building for:
// ffmpeg-static downloads the ffmpeg of the computer it is installed on.
import { cpSync, rmSync, mkdirSync } from 'node:fs';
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
console.log('server ready in', to);
