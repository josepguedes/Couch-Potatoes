import { afterEach, describe, expect, it, vi } from 'vitest';
import { rankStreams, type Candidate } from './ranking';
import { pickReachable } from './warmup';

const ctx = {
  bandwidthMbps: 30,
  canPlayHevc: false,
  canPlaySurround: false,
  serverAvailable: false,
  runtimeMin: 120,
};

describe('pickReachable', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('does not ask a debrid link anything, and never calls it dead', async () => {
    const fetchSpy = vi.fn(async () => {
      throw new TypeError('blocked by CORS');
    });
    vi.stubGlobal('fetch', fetchSpy);
    const link: Candidate = {
      href: 'https://torrentio.strem.fun/resolve/torbox/KEY/' + 'a'.repeat(40) + '/null/0/f.mp4',
      kind: 'direct',
      name: '[TB+] Torrentio\n1080p',
      title: 'Movie.2026.1080p.WEBRip.x264.AAC-GRP',
      source: 'Torrentio',
    };
    const [best] = rankStreams([link], ctx);
    const { pick, dead } = await pickReachable([best!], new AbortController().signal);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(pick.href).toBe(link.href);
    expect(dead).toEqual([]);
  });

  it('still calls an unreachable ordinary link dead', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('network down');
      }),
    );
    const link: Candidate = {
      href: 'https://cdn.example/f.mp4',
      kind: 'direct',
      name: '1080p',
      title: 'Movie.2026.1080p.x264.AAC',
      source: 'Addon',
    };
    const [best] = rankStreams([link], ctx);
    const { dead } = await pickReachable([best!], new AbortController().signal);
    expect(dead).toEqual([link.href]);
  });
});
