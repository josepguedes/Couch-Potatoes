import { useEffect } from 'react';
import { useChristmas } from '@/features/christmas/christmas';
import { inDesktopApp } from '@/lib/desktop';

/** The desktop app's own update, as the app reports it (see desktop/updater.cjs). */
export type DesktopUpdate = {
  /** Set by app versions that wait for the person to choose; older ones download by themselves. */
  chosen?: boolean;
  status: 'idle' | 'available' | 'downloading' | 'ready' | 'manual';
  version?: string;
  percent?: number;
};

declare global {
  interface Window {
    /** Only present inside the desktop app (see desktop/preload.cjs). */
    couchDesktop?: {
      setChristmas: (on: boolean) => void;
      getUpdate?: () => Promise<DesktopUpdate>;
      onUpdate?: (callback: (state: DesktopUpdate) => void) => () => void;
      installUpdate?: () => void;
      getServer?: () => Promise<{ running: boolean; report: string } | null>;
    };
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
