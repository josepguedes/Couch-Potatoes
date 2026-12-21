import { describe, expect, it } from 'vitest';
import { addAttempt, LOCK_MS, NO_ATTEMPTS, secondsLeft } from './attempts';

const tries = (n: number) =>
  Array.from({ length: n }).reduce<typeof NO_ATTEMPTS>((a) => addAttempt(a, 1000), NO_ATTEMPTS);

describe('attempts', () => {
  it('allows 10 tries before waiting a minute', () => {
    expect(secondsLeft(tries(9), 1000)).toBe(0);
    expect(secondsLeft(tries(10), 1000)).toBe(60);
  });
  it('starts again after the wait', () => {
    expect(addAttempt(tries(10), 1000 + LOCK_MS)).toEqual({ count: 1, lockedUntil: 0 });
  });
});
