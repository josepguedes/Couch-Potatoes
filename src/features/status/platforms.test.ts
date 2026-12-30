import { describe, expect, it } from 'vitest';
import { currentPlatform, isApp, OPEN_WHILE_DOWN, overallOf } from './platforms';

describe('platforms', () => {
  it('knows where the page runs: the television first, then the computer app, then the phone app', () => {
    const none = { tv: false, desktop: false, mobile: false };
    expect(currentPlatform(none)).toBe('web');
    expect(currentPlatform({ ...none, mobile: true })).toBe('mobile');
    expect(currentPlatform({ ...none, desktop: true })).toBe('desktop');
    expect(currentPlatform({ tv: true, desktop: false, mobile: true })).toBe('tv');
  });

  it('blocks the apps and not the website', () => {
    expect(['web', 'desktop', 'mobile', 'tv'].map((p) => isApp(p as never))).toEqual([
      false,
      true,
      true,
      true,
    ]);
  });

  it('keeps sign-in, the status and the back office open while an app is blocked', () => {
    for (const path of ['/login', '/status', '/admin', '/admin/status'])
      expect(OPEN_WHILE_DOWN.test(path)).toBe(true);
    for (const path of ['/home', '/movie/1', '/tv/2', '/sports', '/library', '/statuses'])
      expect(OPEN_WHILE_DOWN.test(path)).toBe(false);
  });
});

describe('overallOf', () => {
  it('is all well, partly down, or all down', () => {
    expect(overallOf(0, 4)).toBe('ok');
    expect(overallOf(1, 4)).toBe('partial');
    expect(overallOf(4, 4)).toBe('major');
  });
});
