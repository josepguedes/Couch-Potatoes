import { useEffect } from 'react';

/** Gets the player and its converter (about 10 MB, kept) ready before the first Play. */
export function useReadyPlayer(enabled: boolean) {
  useEffect(() => {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (!enabled || conn?.saveData) return;
    const id = setTimeout(() => {
      void import('@/features/player/Player').catch(() => {});
      void import('@/features/player/ondevice/ffmpeg').then((m) => m.loadFFmpeg()).catch(() => {});
    }, 2500);
    return () => clearTimeout(id);
  }, [enabled]);
}
