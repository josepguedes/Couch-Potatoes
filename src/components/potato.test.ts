import { describe, expect, it } from 'vitest';
import favicon from '../../public/favicon.svg?raw';
import { POTATO_INNER, POTATO_VIEWBOX } from './potato';

describe('the mascot', () => {
  it('is the same drawing in the favicon and in the app', () => {
    expect(favicon).toContain(POTATO_INNER);
  });

  it('has a transparent background and the same framing', () => {
    // No background shape (the tooth is the only rect, and it is small), and no page-dark fill.
    expect(favicon).not.toMatch(/<rect[^>]*width="(56|64)"/);
    expect(favicon).not.toContain('#0b0d12');
    expect(favicon).toContain(`viewBox="${POTATO_VIEWBOX}"`);
  });

  it('keeps the parts the loader animates', () => {
    expect(POTATO_INNER).toContain('class="cp-eyes"');
    expect(POTATO_INNER).toContain('class="cp-sprout"');
  });

  it('is balanced markup with no scripts or external references', () => {
    expect(POTATO_INNER).not.toMatch(/<script|href=|url\(/i);
    const opens = (POTATO_INNER.match(/<g[ >]/g) ?? []).length;
    expect(opens).toBe((POTATO_INNER.match(/<\/g>/g) ?? []).length);
  });
});
