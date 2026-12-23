import { describe, expect, it } from 'vitest';
import { formatRemaining, nextRefreshAt } from './nextRefresh';

describe('nextRefreshAt', () => {
  it('is today at 04:00 UTC when that is still ahead', () => {
    const now = Date.UTC(2026, 11, 23, 1, 30);
    expect(nextRefreshAt(now)).toBe(Date.UTC(2026, 11, 23, 4));
  });

  it('is tomorrow at 04:00 UTC once it has passed (or is exactly now)', () => {
    expect(nextRefreshAt(Date.UTC(2026, 11, 23, 9, 0))).toBe(Date.UTC(2026, 11, 24, 4));
    expect(nextRefreshAt(Date.UTC(2026, 11, 23, 4, 0))).toBe(Date.UTC(2026, 11, 24, 4));
  });

  it('rolls over the end of the year', () => {
    expect(nextRefreshAt(Date.UTC(2026, 11, 31, 23, 0))).toBe(Date.UTC(2027, 0, 1, 4));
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
