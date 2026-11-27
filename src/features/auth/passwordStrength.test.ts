import { describe, expect, it } from 'vitest';
import { passwordStrength } from './passwordStrength';

describe('passwordStrength', () => {
  it('is 0 for nothing and rises with length and variety', () => {
    expect(passwordStrength('')).toBe(0);
    expect(passwordStrength('abc')).toBe(1);
    expect(passwordStrength('sunsetbeach')).toBe(1);
    expect(passwordStrength('Sunset9B')).toBe(3);
    expect(passwordStrength('Sunset9Beach!xyz')).toBe(4);
  });

  it('never calls a common pattern strong', () => {
    expect(passwordStrength('password123456')).toBeLessThanOrEqual(1);
    expect(passwordStrength('aaaaaaaaaaaaaaa')).toBe(1);
  });
});
