import { describe, expect, it } from 'vitest';
import { isSessionExpired, SESSION_MAX_AGE_MS } from './sessionPolicy';

describe('isSessionExpired', () => {
  const now = 1_000_000_000_000;
  it('keeps a fresh login', () => {
    expect(isSessionExpired(now - 1000, false, false, now)).toBe(false);
  });
  it('expires after 7 days', () => {
    expect(isSessionExpired(now - SESSION_MAX_AGE_MS - 1, false, true, now)).toBe(true);
    expect(isSessionExpired(now - SESSION_MAX_AGE_MS + 1000, false, true, now)).toBe(false);
  });
  it('ends a non-remembered login once the browser session is gone', () => {
    expect(isSessionExpired(now, true, false, now)).toBe(true);
    expect(isSessionExpired(now, true, true, now)).toBe(false);
  });
});
