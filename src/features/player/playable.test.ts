import { describe, expect, it } from 'vitest';
import { hasPlayableSource } from './playable';
import type { Candidate } from './ranking';

const direct = (href: string, name = '1080p'): Candidate => ({
  href,
  kind: 'direct',
  name,
  title: null,
  source: 'x',
});
const torrent: Candidate = {
  href: 'magnet:?xt=urn:btih:abc',
  kind: 'torrent',
  name: null,
  title: null,
  source: 'x',
  torrent: { infoHash: 'abc', fileIdx: null, trackers: [] },
};
const external: Candidate = {
  href: 'https://site',
  kind: 'external',
  name: null,
  title: null,
  source: 'x',
};

describe('hasPlayableSource', () => {
  it('is false for an empty list or links that only open another site', () => {
    expect(hasPlayableSource([], true)).toBe(false);
    expect(hasPlayableSource([external], true)).toBe(false);
  });
  it('counts direct links', () => {
    expect(hasPlayableSource([direct('https://cdn/a.mp4')], false)).toBe(true);
  });
  it('counts torrents only when there is a streaming server', () => {
    expect(hasPlayableSource([torrent], true)).toBe(true);
    expect(hasPlayableSource([torrent], false)).toBe(false);
  });
  it('does not count a debrid file that is not cached yet', () => {
    expect(hasPlayableSource([direct('https://rd.example/realdebrid/abc/file')], true)).toBe(false);
    expect(
      hasPlayableSource([direct('https://rd.example/realdebrid/abc/file', '[RD+] 1080p')], true),
    ).toBe(true);
  });
});
