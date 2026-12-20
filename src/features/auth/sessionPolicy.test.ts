import { describe, expect, it } from 'vitest';
import { isSessionExpired, SESSION_MAX_AGE_MS } from './sessionPolicy';

describe('isSessionExpired', () => {
  const now = 1_000_000_000_000;
  it('keeps a fresh login', () => {
    expect(isSessionExpired(now - 1000, now)).toBe(false);
  });
  it('lasts 3 months, then ends', () => {
    expect(SESSION_MAX_AGE_MS).toBe(90 * 24 * 3600 * 1000);
    expect(isSessionExpired(now - SESSION_MAX_AGE_MS - 1, now)).toBe(true);
    expect(isSessionExpired(now - SESSION_MAX_AGE_MS + 1000, now)).toBe(false);
  });
  it('has no opinion about a login with no stamp', () => {
    expect(isSessionExpired(null, now)).toBe(false);
  });
});
