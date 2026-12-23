// Copies ffmpeg's WebAssembly core from node_modules into public/ffmpeg/ (served from our own
// address: the page's security policy only allows scripts from there). Runs before dev/build;
// the copies are not committed.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const from = path.join('node_modules', '@ffmpeg', 'core', 'dist', 'esm');
const to = path.join('public', 'ffmpeg');
if (!existsSync(from)) {
  console.warn('copy-ffmpeg: @ffmpeg/core is not installed, skipped');
  process.exit(0);
}
mkdirSync(to, { recursive: true });
for (const file of ['ffmpeg-core.js', 'ffmpeg-core.wasm'])
  copyFileSync(path.join(from, file), path.join(to, file));
