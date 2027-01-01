import { describe, expect, it } from 'vitest';
import type { SportsItem } from '@/features/sports/sports';
import { channelKey, groupChannels } from './tv';

const item = (id: string, name: string, poster: string | null = null): SportsItem => ({
  id,
  name,
  poster,
  when: null,
  genres: [],
});

describe('channels', () => {
  it('reads the quality and the backup as the same channel', () => {
    expect(channelKey('BEIN SPORTS 1 FHD')).toBe(channelKey('beIN Sports 1 [HD]'));
    expect(channelKey('SPORT TV 3 (BACKUP)')).toBe(channelKey('Sport TV 3'));
  });

  it('keeps apart the numbered feeds of the addon, which may differ in language', () => {
    expect(channelKey('NICKELODEON (1)')).not.toBe(channelKey('NICKELODEON (2)'));
  });

  it('keeps apart channels that only a number or a country tells apart', () => {
    expect(channelKey('Sport TV 1')).not.toBe(channelKey('Sport TV 2'));
    expect(channelKey('CNN (US)')).not.toBe(channelKey('CNN (UK)'));
  });

  it('gathers the versions of a channel in one card, the best picture first', () => {
    const found = groupChannels(
      [
        item('a', 'Cartoon Network SD'),
        item('b', 'Cartoon Network FHD', 'logo.png'),
        item('c', 'Disney Channel'),
      ],
      true,
    );
    expect(found.map((c) => [c.name, c.ids])).toEqual([
      ['Cartoon Network', ['b', 'a']],
      ['Disney Channel', ['c']],
    ]);
    expect(found[0]!.poster).toBe('logo.png');
  });
});
