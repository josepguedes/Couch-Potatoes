import { mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const { localFile } = createRequire(import.meta.url)('../desktop/site.cjs') as {
  localFile: (dir: string, pathname: string) => string | null;
};

const dir = mkdtempSync(path.join(tmpdir(), 'site-'));
writeFileSync(path.join(dir, 'index.html'), '');
writeFileSync(path.join(dir, 'app.js'), '');
const index = path.join(dir, 'index.html');

describe('the interface bundled in the desktop app', () => {
  it('serves its files, and the start page for the routes', () => {
    expect(localFile(dir, '/app.js')).toBe(path.join(dir, 'app.js'));
    expect(localFile(dir, '/')).toBe(index);
    expect(localFile(dir, '/title/movie/603')).toBe(index);
  });

  it('never reaches outside its folder, and says when a file is missing', () => {
    expect(localFile(dir, '/..%2f..%2fetc%2fpasswd')).toBe(index);
    expect(localFile(dir, '/gone.js')).toBeNull();
    expect(localFile(dir, '/%')).toBeNull();
  });
});
