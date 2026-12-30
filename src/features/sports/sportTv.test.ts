import { describe, expect, it } from 'vitest';
import { sportTvChannel } from './sportTv';

describe('Sport TV channels', () => {
  it('reads the number of the channel from its name', () => {
    expect(sportTvChannel('SPORT TV 1 FHD')).toBe('1');
    expect(sportTvChannel('SPORT.TV3')).toBe('3');
    expect(sportTvChannel('Sport Tv + HD')).toBe('+');
    expect(sportTvChannel('SPORT.TV +')).toBe('+');
    expect(sportTvChannel('Eleven Sports 1')).toBeNull();
    expect(sportTvChannel('Sport TV 10')).toBeNull();
  });
});
