import type { Platform } from '@/lib/database.types';
import { inDesktopApp, inMobileApp, inTvApp } from '@/lib/desktop';

/** In the order they are listed. */
export const PLATFORMS: readonly Platform[] = ['web', 'desktop', 'mobile', 'tv'];

/** Which of them this page is running in. */
export function currentPlatform(
  where: { tv: boolean; desktop: boolean; mobile: boolean } = {
    tv: inTvApp,
    desktop: inDesktopApp,
    mobile: inMobileApp,
  },
): Platform {
  if (where.tv) return 'tv';
  if (where.desktop) return 'desktop';
  if (where.mobile) return 'mobile';
  return 'web';
}

/** The apps are blocked while they are down; the website only says so. */
export const isApp = (platform: Platform): boolean => platform !== 'web';

/** What an app lets through while blocked: signing in, the status itself, and the back office. */
export const OPEN_WHILE_DOWN = /^\/(login|status|admin)(\/|$)/;

export type Overall = 'ok' | 'partial' | 'major';

/** All well, some of it down, or all of it down. */
export const overallOf = (down: number, total: number): Overall =>
  down === 0 ? 'ok' : down >= total ? 'major' : 'partial';
