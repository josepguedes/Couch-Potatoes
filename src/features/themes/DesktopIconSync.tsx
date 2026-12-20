import { useEffect } from 'react';
import { useChristmas } from '@/features/christmas/christmas';
import { inDesktopApp } from '@/lib/desktop';

declare global {
  interface Window {
    /** Only present inside the desktop app (see desktop/preload.cjs). */
    couchDesktop?: { setChristmas: (on: boolean) => void };
  }
}

/** Desktop app only: the Santa-hat icon at Christmas, and no page scrollbar. */
export function DesktopIconSync() {
  const christmas = useChristmas();
  useEffect(() => {
    if (inDesktopApp) window.couchDesktop?.setChristmas(christmas);
  }, [christmas]);
  useEffect(() => {
    if (inDesktopApp) document.documentElement.classList.add('in-app');
  }, []);
  return null;
}
