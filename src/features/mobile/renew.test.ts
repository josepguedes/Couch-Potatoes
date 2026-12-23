import { describe, expect, it } from 'vitest';
import { markRenewed, renewDue, snoozeRenew } from './renew';

const DAY = 86_400_000;
const memory = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
};

describe('iPhone renewal reminder', () => {
  it('starts the clock on first run and stays quiet', () => {
    const s = memory();
    expect(renewDue(1000, s)).toBe(false);
    expect(renewDue(1000 + 4 * DAY, s)).toBe(false);
  });
  it('is due from day 5', () => {
    const s = memory();
    renewDue(0, s);
    expect(renewDue(5 * DAY, s)).toBe(true);
  });
  it('snoozes for a day, and renewing restarts the clock', () => {
    const s = memory();
    renewDue(0, s);
    snoozeRenew(5 * DAY, s);
    expect(renewDue(5.5 * DAY, s)).toBe(false);
    expect(renewDue(6 * DAY, s)).toBe(true);
    markRenewed(6 * DAY, s);
    expect(renewDue(7 * DAY, s)).toBe(false);
  });
});
