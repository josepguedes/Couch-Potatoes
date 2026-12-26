import { describe, expect, it } from 'vitest';
import type { AddonStream } from '@/features/addons/stremio';
import { bySport, channelName, forSpeed, groupChannels, parseSports, rankSources } from './sports';

const stream = (href: string, name: string, more: Partial<AddonStream> = {}): AddonStream => ({
  href,
  name,
  title: null,
  kind: 'direct',
  ...more,
});

describe('live sport', () => {
  it('has one section per sport, football first and the mixed channels last', () => {
    const sections = bySport(
      parseSports({
        metas: [
          { id: 'leaf:x', name: 'ESPN', genres: ['Sports'] },
          { id: 'streamed:b', name: 'C vs D', genres: ['American Football'] },
          { id: 'streamed:a', name: 'A vs B', genres: ['Football', 'Premier League'] },
        ],
      }),
    );
    expect(sections.map((s) => s.sport)).toEqual(['Football', 'American Football', 'Sports']);
    expect(sections[2]!.channels).toHaveLength(1);
  });

  it('starts with the best picture the connection can keep up with', () => {
    const sources = [
      stream('a', '1920x1080 · ~12 Mbps'),
      stream('b', '1920x1080 · ~6 Mbps'),
      stream('c', '1280x720 · ~3 Mbps'),
    ];
    expect(forSpeed(sources, 50).map((s) => s.href)).toEqual(['a', 'b', 'c']);
    expect(forSpeed(sources, 10).map((s) => s.href)).toEqual(['b', 'c', 'a']);
    expect(forSpeed(sources, 2).map((s) => s.href)).toEqual(['c', 'b', 'a']);
  });

  it('puts the versions of a channel together, the best first', () => {
    expect(channelName('BEIN SPORTS 1 PREMIUM 4K H265 (1)')).toBe('BEIN SPORTS 1');
    const channels = groupChannels(
      parseSports({
        metas: [
          { id: 'sd', name: 'Sport TV 1 SD' },
          { id: 'fhd', name: '(FHD) : SPORT TV 1' },
          { id: 'two', name: 'Sport TV 2 HD' },
        ],
      }),
      false,
    );
    expect(channels.map((c) => c.ids)).toEqual([['fhd', 'sd'], ['two']]);
  });

  it('tries the best source that plays here first and keeps the pages to open apart', () => {
    const { playable, external } = rankSources(
      [
        stream('http://x/low.m3u8', 'LOW QUALITY', { notWebReady: true }),
        stream('https://x/hd.m3u8', 'HD'),
        stream('https://x/fhd.m3u8', 'FHD'),
        stream('https://x/fhd.m3u8', 'FHD'),
        stream('https://x/ad', 'Watch an ad', { kind: 'external' }),
        stream('https://x/health', 'Tip'),
        stream('https://x/locked.m3u8', '🔒 Premium'),
      ],
      { canPlayHevc: false, secure: true },
    );
    expect(playable.map((s) => s.name)).toEqual(['FHD', 'HD', 'LOW QUALITY']);
    expect(external.map((s) => s.name)).toEqual(['Watch an ad', 'Tip', '🔒 Premium']);
  });
});
