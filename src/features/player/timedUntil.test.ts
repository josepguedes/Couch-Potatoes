import { describe, expect, it } from 'vitest';
import { timedUntil } from './localSync';

describe('timedUntil', () => {
  const lines: [number, number][] = [
    [100, 102],
    [130, 133],
    [160, 162],
    [400, 402],
  ];
  it('follows the lines on from where the viewer is', () => {
    expect(timedUntil(lines, 105)).toBe(162);
    expect(timedUntil(lines, 395)).toBe(402);
  });
  it('is null where nothing is timed', () => {
    expect(timedUntil(lines, 300)).toBeNull();
    expect(timedUntil([], 10)).toBeNull();
  });
});
