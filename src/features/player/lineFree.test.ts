import { describe, expect, it } from 'vitest';
import { hasRoom } from './lineFree';

const at = (ahead: number, more = {}) =>
  hasRoom({ was: false, ahead, left: 1000, playingMs: 0, ...more });

describe('hasRoom', () => {
  it('leaves the connection to a video that is only starting', () => {
    expect(at(0)).toBe(false);
    expect(at(8)).toBe(false);
  });
  it('is free with plenty in hand, or everything up to the end', () => {
    expect(at(15)).toBe(true);
    expect(at(3, { left: 3.5 })).toBe(true);
  });
  it('does not flicker, but gives way when the video runs short', () => {
    expect(at(8, { was: true })).toBe(true);
    expect(at(4, { was: true, playingMs: 60_000 })).toBe(false);
  });
  it('shares the connection sooner when what is read is kept for both', () => {
    expect(at(5, { shared: true })).toBe(true);
    expect(at(2, { shared: true, was: true })).toBe(true);
    expect(at(1, { shared: true, was: true })).toBe(false);
  });
  it('shares it from the start when both read the same place', () => {
    expect(at(0, { shared: true, starting: true })).toBe(true);
    expect(at(0, { starting: true })).toBe(false);
  });
  it('does not wait for ever for a heavy file', () => {
    expect(at(8, { playingMs: 20_000 })).toBe(true);
  });
});
