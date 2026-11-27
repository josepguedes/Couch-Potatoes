import { describe, expect, it } from 'vitest';
import { formatRelease, isUnreleased, tomorrow } from './release';

const NOW = new Date(2026, 10, 27, 15, 0); // 27 Nov 2026

describe('release dates', () => {
  it('knows what is still to come', () => {
    expect(isUnreleased('2026-11-28', NOW)).toBe(true);
    expect(isUnreleased('2026-11-27', NOW)).toBe(false);
    expect(isUnreleased('2025-01-01', NOW)).toBe(false);
    expect(isUnreleased('', NOW)).toBe(false);
    expect(isUnreleased(undefined, NOW)).toBe(false);
  });

  it('gives tomorrow for the TMDB filter', () => {
    expect(tomorrow(NOW)).toBe('2026-11-28');
    expect(tomorrow(new Date(2026, 11, 31))).toBe('2027-01-01');
  });

  it('shows the year only when it is not this year', () => {
    expect(formatRelease('2026-12-12', 'en', NOW)).toBe('12 Dec');
    expect(formatRelease('2027-03-05', 'en', NOW)).toContain('2027');
  });
});
