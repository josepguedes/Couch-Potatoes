import { describe, expect, it } from 'vitest';
import { isOtherSport } from './offTopic';

const src = (name: string) => ({ name, title: null });

describe('channels of another sport under a game', () => {
  it('leaves out a channel of another sport', () => {
    expect(isOtherSport(src('(FHD) : SKY SPORTS F1'), 'Sports', 'PDC World Championships')).toBe(
      true,
    );
    expect(isOtherSport(src('US: GOLF CHANNEL HD'), 'Basketball', 'Notre Dame vs Iowa')).toBe(true);
    expect(isOtherSport(src('(FHD) : SKY SPORTS FOOTBALL'), 'Tennis', 'A vs B')).toBe(true);
  });
  it('keeps the channel of the game, and those that name no sport', () => {
    expect(isOtherSport(src('(4K) : SKY SPORTS DARTS'), 'Sports', 'PDC World Championships')).toBe(
      false,
    );
    expect(
      isOtherSport(src('(FHD) : SKY SPORTS FOOTBALL'), 'Football', 'Burnley vs Sheffield'),
    ).toBe(false);
    expect(isOtherSport(src('(FHD) : TSN 1'), 'Basketball', 'Purdue vs Michigan')).toBe(false);
    expect(isOtherSport(src('SKY SPORTS MAIN EVENT'), 'Football', 'Burnley vs Sheffield')).toBe(
      false,
    );
  });
});
