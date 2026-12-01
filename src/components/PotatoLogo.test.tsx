import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MiniPotato } from '@/components/ui/LogoLoader';
import { PotatoLogo } from './PotatoLogo';
import { POTATO_INNER, POTATO_VIEWBOX } from './potato';

describe('PotatoLogo', () => {
  it('draws the mascot at the size and with the classes it is given', () => {
    const html = renderToStaticMarkup(<PotatoLogo className="cp-potato size-12" />);
    expect(html).toContain(`viewBox="${POTATO_VIEWBOX}"`);
    expect(html).toContain('class="cp-potato size-12"');
    expect(html).toContain(POTATO_INNER);
  });

  it('is the potato inside posters while they load', () => {
    expect(renderToStaticMarkup(<MiniPotato />)).toContain('class="cp-shades"');
  });
});
