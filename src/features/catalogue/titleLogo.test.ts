import { describe, expect, it } from 'vitest';
import { brightness, pickLogo, type Logo } from './titleLogo';

const logo = (file_path: string, iso_639_1: string | null, vote_average = 0): Logo => ({
  file_path,
  iso_639_1,
  vote_average,
  aspect_ratio: 3,
});

describe('pickLogo', () => {
  it("prefers the viewer's language, then English", () => {
    const logos = [logo('/en.png', 'en', 9), logo('/pt.png', 'pt', 1)];
    expect(pickLogo(logos, 'pt')?.file_path).toBe('/pt.png');
    expect(pickLogo(logos.slice(0, 1), 'pt')?.file_path).toBe('/en.png');
  });
  it('takes the best liked and leaves SVGs and other languages out', () => {
    const logos = [logo('/a.svg', 'en', 9), logo('/b.png', 'en', 2), logo('/c.png', 'en', 5)];
    expect(pickLogo(logos, 'en')?.file_path).toBe('/c.png');
    expect(pickLogo([logo('/ja.png', 'ja', 9)], 'en')).toBeNull();
    expect(pickLogo(undefined, 'en')).toBeNull();
  });
});

describe('brightness', () => {
  it('counts only what can be seen', () => {
    expect(brightness([0, 0, 0, 255, 255, 255, 255, 0])).toBe(0);
    expect(brightness([255, 255, 255, 255])).toBeCloseTo(255);
    expect(brightness([0, 0, 0, 0])).toBe(255);
  });
});
