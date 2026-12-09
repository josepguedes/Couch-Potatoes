import { describe, expect, it } from 'vitest';
import { alongPlayer, tapSeek } from './mobile';

const box = { left: 0, top: 0, width: 400, height: 800 };

describe('alongPlayer', () => {
  it('measures across the screen when upright and down it when turned', () => {
    expect(alongPlayer({ clientX: 100, clientY: 600 }, box, false)).toBe(0.25);
    expect(alongPlayer({ clientX: 100, clientY: 600 }, box, true)).toBe(0.75);
  });

  it('stays between 0 and 1', () => {
    expect(alongPlayer({ clientX: -50, clientY: 0 }, box, false)).toBe(0);
    expect(alongPlayer({ clientX: 900, clientY: 0 }, box, false)).toBe(1);
  });
});

describe('tapSeek', () => {
  it('goes back on the left, forward on the right, nowhere in the middle', () => {
    expect(tapSeek(0.1)).toBe(-10);
    expect(tapSeek(0.9)).toBe(10);
    expect(tapSeek(0.5)).toBe(0);
  });
});
