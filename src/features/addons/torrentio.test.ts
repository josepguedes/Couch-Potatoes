import { describe, expect, it } from 'vitest';
import { isTorrentio, strictTorrentioUrl } from './torrentio';

describe('strictTorrentioUrl', () => {
  it('adds the settings to a bare install link', () => {
    const u = strictTorrentioUrl('https://torrentio.strem.fun/manifest.json');
    expect(u).toMatch(
      /^https:\/\/torrentio\.strem\.fun\/sort=seeders\|qualityfilter=.*\/manifest\.json$/,
    );
    expect(u).toContain('brremux');
    expect(u).toContain('cam');
  });

  it('keeps the debrid key, providers and language, and merges the quality filter', () => {
    const u = strictTorrentioUrl(
      'https://torrentio.strem.fun/providers=yts|sort=size|qualityfilter=480p|language=portuguese|realdebrid=KEY123/manifest.json',
    );
    expect(u).toContain('realdebrid=KEY123');
    expect(u).toContain('providers=yts');
    expect(u).toContain('language=portuguese');
    expect(u).toContain('sort=seeders');
    expect(u).not.toContain('sort=size');
    expect(u).toContain('480p');
    expect(u).toContain('hdrall');
  });

  it('is stable when applied twice', () => {
    const once = strictTorrentioUrl(
      'https://torrentio.strem.fun/qualityfilter=scr,cam/manifest.json',
    );
    expect(strictTorrentioUrl(once)).toBe(once);
  });

  it('leaves unreadable links alone', () => {
    expect(strictTorrentioUrl('nope')).toBe('nope');
    expect(strictTorrentioUrl('https://x.com/other')).toBe('https://x.com/other');
  });
});

describe('isTorrentio', () => {
  it('recognises the host and the manifest id', () => {
    expect(
      isTorrentio({ manifest_url: 'https://torrentio.strem.fun/manifest.json', manifest: {} }),
    ).toBe(true);
    expect(
      isTorrentio({
        manifest_url: 'https://mirror.example/manifest.json',
        manifest: { id: 'com.stremio.torrentio.addon' },
      }),
    ).toBe(true);
    expect(
      isTorrentio({ manifest_url: 'https://other.example/manifest.json', manifest: { id: 'x' } }),
    ).toBe(false);
  });
});
