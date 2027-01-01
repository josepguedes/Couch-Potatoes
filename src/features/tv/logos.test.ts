import { describe, expect, it } from 'vitest';
import { logoLinks, slugOf } from './logos';

describe('the logo of a channel', () => {
  it('names the logo by the channel, without quality or copy', () => {
    expect(slugOf('SPORT TV 1 HD (BACKUP)')).toBe('sport-tv-1');
    expect(slugOf('Sport TV + HD')).toBe('sport-tv-plus');
    expect(slugOf('RTP Memória [HD]')).toBe('rtp-memoria');
  });
  it('tries the addon logo first, then the collection, by its other name too', () => {
    const links = logoLinks('RTP 3', 'https://x/logo.png');
    expect(links[0]).toBe('https://x/logo.png');
    expect(links[1]).toMatch(/portugal\/rtp-noticias-pt\.png$/);
  });
});

describe('a placeholder logo from the addon', () => {
  it('goes after the collection, which has the real one', () => {
    const links = logoLinks('A&E', 'https://placehold.co/900x270.png?text=A%26E');
    expect(links[0]).toMatch(/portugal\/a-e-pt\.png$/);
    expect(links[1]).toMatch(/placehold\.co/);
  });
});
