import { useEffect } from 'react';
import { useChristmas } from '@/features/christmas/christmas';
import { inDesktopApp } from '@/lib/desktop';

declare global {
  interface Window {
    /** Only present inside the desktop app (see desktop/preload.cjs). */
    couchDesktop?: { setChristmas: (on: boolean) => void };
  }
}

/** In the desktop app, the dock/taskbar icon wears the Santa hat whenever the site does. */
export function DesktopIconSync() {
  const christmas = useChristmas();
  useEffect(() => {
    if (inDesktopApp) window.couchDesktop?.setChristmas(christmas);
  }, [christmas]);
  return null;
}
