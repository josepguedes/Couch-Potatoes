import { describe, expect, it } from 'vitest';
import { formatRemaining, lastRefresh } from './nextRefresh';

describe('lastRefresh', () => {
  const at = (h: number) => ({ updated_at: new Date(Date.UTC(2026, 11, 23, h)).toISOString() });

  it('is the addon that was read the longest ago', () => {
    expect(lastRefresh([at(9), at(4), at(16)])).toBe(Date.UTC(2026, 11, 23, 4));
  });

  it("counts this device's own check: an addon that is down doesn't ask for more", () => {
    const here = Date.UTC(2026, 11, 23, 12);
    expect(lastRefresh([at(4), at(16)], here)).toBe(here);
    expect(lastRefresh([], 0)).toBe(0);
  });
});

describe('formatRemaining', () => {
  it('shows hours and minutes, rounding the minute up', () => {
    expect(formatRemaining((3 * 60 + 12) * 60_000)).toBe('3 h 12 min');
    expect(formatRemaining(3 * 3600_000)).toBe('3 h');
    expect(formatRemaining(12 * 60_000 - 1000)).toBe('12 min');
    expect(formatRemaining(30_000)).toBe('1 min');
    expect(formatRemaining(0)).toBe('< 1 min');
  });
});
