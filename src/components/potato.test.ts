import { describe, expect, it } from 'vitest';
import favicon from '../../public/favicon.svg?raw';
import { CHRISTMAS_INNER, POTATO_INNER, POTATO_VIEWBOX, potatoArt } from './potato';

describe('the mascot', () => {
  it('is the same drawing in the favicon and in the app', () => {
    expect(favicon).toContain(POTATO_INNER);
  });

  it('has a transparent background and the same framing', () => {
    // No background shape , and no page-dark fill.
    expect(favicon).not.toMatch(/<rect[^>]*width="(56|64)"/);
    expect(favicon).not.toContain('#0b0d12');
    expect(favicon).toContain(`viewBox="${POTATO_VIEWBOX}"`);
  });

  it('keeps the parts the loader animates', () => {
    expect(POTATO_INNER).toContain('class="cp-shades"');
    expect(POTATO_INNER).toContain('class="cp-glint"');
    expect(POTATO_INNER).toContain('class="cp-sprout"');
  });

  it('is balanced markup with no scripts or external references', () => {
    expect(POTATO_INNER).not.toMatch(/<script|href=|url\(/i);
    const opens = (POTATO_INNER.match(/<g[ >]/g) ?? []).length;
    expect(opens).toBe((POTATO_INNER.match(/<\/g>/g) ?? []).length);
  });

  it('has a Christmas version in a Santa hat, without the sprout poking out', () => {
    expect(CHRISTMAS_INNER).toContain('class="cp-hat"');
    expect(CHRISTMAS_INNER).toContain('class="cp-shades"');
    expect(CHRISTMAS_INNER).not.toContain('cp-sprout');
    expect(CHRISTMAS_INNER).not.toMatch(/<script|href=|url\(/i);
    expect((CHRISTMAS_INNER.match(/<g[ >]/g) ?? []).length).toBe(
      (CHRISTMAS_INNER.match(/<\/g>/g) ?? []).length,
    );
    expect(potatoArt(true).inner).toBe(CHRISTMAS_INNER);
    expect(potatoArt(false).inner).toBe(POTATO_INNER);
  });
});
