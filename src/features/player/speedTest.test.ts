import { describe, expect, it } from 'vitest';
import { mbpsFrom } from './speedTest';

describe('mbpsFrom', () => {
  it('turns bytes over time into Mbit/s', () => {
    expect(mbpsFrom(1_250_000, 1000)).toBe(10);
  });
  it('says nothing for too little data', () => {
    expect(mbpsFrom(50_000, 1000)).toBeNull();
    expect(mbpsFrom(1_000_000, 0)).toBeNull();
  });
});
