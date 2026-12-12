import { describe, expect, it } from 'vitest';
import { inSeason, parseOverride, resolveChristmas, untilChristmas } from './christmas';

describe('the Christmas season', () => {
  it('runs from 1 December to 6 January', () => {
    expect(inSeason(new Date(2026, 10, 30))).toBe(false);
    expect(inSeason(new Date(2026, 11, 1))).toBe(true);
    expect(inSeason(new Date(2026, 11, 25))).toBe(true);
    expect(inSeason(new Date(2027, 0, 6))).toBe(true);
    expect(inSeason(new Date(2027, 0, 7))).toBe(false);
    expect(inSeason(new Date(2026, 6, 15))).toBe(false);
  });

  it('follows the back office: automatic uses the calendar, on and off force it', () => {
    const july = new Date(2026, 6, 15);
    const xmas = new Date(2026, 11, 25);
    expect(resolveChristmas(july, null, 'auto')).toBe(false);
    expect(resolveChristmas(xmas, null, 'auto')).toBe(true);
    expect(resolveChristmas(july, null, 'on')).toBe(true);
    expect(resolveChristmas(xmas, null, 'off')).toBe(false);
  });

  it('lets this browser preview over the back office', () => {
    const july = new Date(2026, 6, 15);
    expect(resolveChristmas(july, 'on', 'off')).toBe(true);
    expect(resolveChristmas(new Date(2026, 11, 25), 'off', 'on')).toBe(false);
  });

  it('counts down to Christmas Day, then stops', () => {
    expect(untilChristmas(new Date(2026, 11, 8, 17, 30))).toEqual({
      days: 16,
      hours: 6,
      minutes: 30,
    });
    expect(untilChristmas(new Date(2026, 11, 25, 9))).toBeNull();
    expect(untilChristmas(new Date(2027, 0, 2))).toBeNull();
  });

  it('reads ?xmas= values', () => {
    expect(parseOverride('on')).toBe('on');
    expect(parseOverride('auto')).toBe('auto');
    expect(parseOverride('maybe')).toBeUndefined();
    expect(parseOverride(null)).toBeUndefined();
  });
});
