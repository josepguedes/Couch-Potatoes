import { describe, expect, it } from 'vitest';
import { barZoom } from './barCrop';

const HD = { w: 1920, h: 1080 };
const wide = { x: 0, y: 0.128 };

describe('barZoom', () => {
  it('leaves the original shape and pictures without bars alone', () => {
    expect(barZoom('fit', wide, HD, HD)).toBeNull();
    expect(barZoom('fill', { x: 0, y: 0 }, HD, HD)).toBeNull();
    expect(barZoom('fill', null, HD, HD)).toBeNull();
  });
  it('zooms until the bars are off the screen', () => {
    const z = barZoom('fill', wide, HD, HD)!;
    expect(z.x).toBe(z.y);
    expect(1080 * (1 - 2 * wide.y) * z.y).toBeCloseTo(1080);
  });
  it('stretches only the side with bars', () => {
    expect(barZoom('stretch', wide, HD, HD)).toEqual({ x: 1, y: 1 / (1 - 0.256) });
  });
  it('does not zoom when the screen already cuts the bars off', () => {
    expect(barZoom('fill', wide, HD, { w: 2640, h: 1080 })).toBeNull();
  });
});
