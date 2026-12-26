import { afterEach, describe, expect, it, vi } from 'vitest';
import { entryOf, isMissingPiece, piece } from './chunks';

const site = (reloadedAt: number | null, onLine = true) => {
  const reload = vi.fn();
  const kept = new Map<string, string>(reloadedAt ? [['cp.reloadedAt', String(reloadedAt)]] : []);
  vi.stubGlobal('navigator', { onLine });
  vi.stubGlobal('window', { location: { reload } });
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => kept.set(k, v),
  });
  return reload;
};
const gone = async () => {
  throw new TypeError('Importing a module script failed.');
};
afterEach(() => vi.unstubAllGlobals());

describe('pieces of the site', () => {
  it('tries again before anything else', async () => {
    const reload = site(null);
    const load = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue('page');
    expect(await piece(load)()).toBe('page');
    expect(reload).not.toHaveBeenCalled();
  });

  it('opens the latest version when a piece is gone', async () => {
    const reload = site(null);
    void piece(gone)();
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1), 2000);
  });

  it('never reloads over and over, nor without network', async () => {
    let reload = site(Date.now() - 5000);
    await expect(piece(gone)()).rejects.toThrow('module script');
    expect(reload).not.toHaveBeenCalled();
    reload = site(null, false);
    await expect(piece(gone)()).rejects.toThrow('module script');
    expect(reload).not.toHaveBeenCalled();
  });

  it('tells one version from another by the file it starts from', () => {
    expect(entryOf('<script type="module" src="/assets/index-Ab_1-x.js"></script>')).toBe(
      '/assets/index-Ab_1-x.js',
    );
    expect(entryOf('<html>offline</html>')).toBeNull();
  });

  it('knows the message of each browser', () => {
    expect(isMissingPiece(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isMissingPiece(new TypeError('Failed to fetch dynamically imported module: x'))).toBe(
      true,
    );
    expect(isMissingPiece(new Error("Cannot read properties of undefined (reading 'id')"))).toBe(
      false,
    );
  });
});

describe('the app of a television', () => {
  it('opens the new version by itself, but never over a film', async () => {
    vi.useFakeTimers();
    vi.resetModules();
    const reload = site(null);
    vi.stubGlobal('window', { location: { reload } });
    vi.stubGlobal('navigator', { onLine: true, userAgent: 'CouchPotatoesTV/1.2.0' });
    const classes = new Set(['cp-playing']);
    let version = 'a';
    vi.stubGlobal('document', {
      documentElement: {
        innerHTML: '<script src="/assets/index-a.js">',
        classList: { contains: (c: string) => classes.has(c) },
      },
      activeElement: null,
      visibilityState: 'visible',
      addEventListener: () => {},
    });
    vi.stubGlobal('fetch', async (path: string) => ({
      ok: true,
      text: async () => (path === '/' ? `<script src="/assets/index-${version}.js">` : path),
    }));
    const { watchForUpdate } = await import('./chunks');
    watchForUpdate();
    version = 'b';
    await vi.advanceTimersByTimeAsync(3 * 60_000);
    expect(reload).not.toHaveBeenCalled();
    classes.clear();
    await vi.advanceTimersByTimeAsync(3 * 60_000);
    expect(reload).toHaveBeenCalled();
    vi.useRealTimers();
  });
});
