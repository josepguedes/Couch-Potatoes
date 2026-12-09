/**
 * Watching on a phone: the video turns to landscape (by locking the screen where the
 * browser allows it, otherwise by turning the player itself, as on iPhone), taps behave
 * like a phone video app, and the seek bar works whichever way the player is turned.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';

function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const m = window.matchMedia?.(query);
      m?.addEventListener('change', onChange);
      return () => m?.removeEventListener('change', onChange);
    },
    () => window.matchMedia?.(query).matches ?? false,
    () => false,
  );
}

type Box = { left: number; top: number; width: number; height: number };
type Point = { clientX: number; clientY: number };

/**
 * How far along the player's own width a touch is (0–1). A player turned 90° has its
 * width running down the screen.
 */
export function alongPlayer(p: Point, box: Box, rotated: boolean): number {
  const f = rotated ? (p.clientY - box.top) / box.height : (p.clientX - box.left) / box.width;
  return Math.min(1, Math.max(0, f || 0));
}

/** Double tap: the left third goes back, the right third forward, the middle does nothing. */
export function tapSeek(fraction: number): -10 | 10 | 0 {
  return fraction < 0.35 ? -10 : fraction > 0.65 ? 10 : 0;
}

type Orientation = ScreenOrientation & { lock?: (o: 'landscape') => Promise<void> };

/** Full screen, then landscape. Both may be refused; the player then turns itself. */
export async function goFullscreen(el: HTMLElement | null, landscape: boolean): Promise<void> {
  try {
    await el?.requestFullscreen?.({ navigationUI: 'hide' });
    if (landscape)
      await (window.screen.orientation as Orientation | undefined)?.lock?.('landscape');
  } catch {
    // not supported (iPhone, desktop): nothing to do
  }
}

export function useMobilePlayer() {
  const touch = useMedia('(pointer: coarse)');
  const portrait = useMedia('(orientation: portrait)');
  // A phone, whichever way it is held (tablets are comfortable either way).
  const phone = useMedia(
    '(pointer: coarse) and (max-width: 600px), (pointer: coarse) and (max-height: 600px)',
  );
  /** The viewer can turn the picture back upright. */
  const [turn, setTurn] = useState(true);

  // The page behind must not scroll or bounce while the player is open.
  useEffect(() => {
    const root = document.documentElement;
    const before = [root.style.overflow, root.style.overscrollBehavior];
    root.style.overflow = 'hidden';
    root.style.overscrollBehavior = 'none';
    return () => {
      [root.style.overflow, root.style.overscrollBehavior] = before as [string, string];
      window.screen.orientation?.unlock?.();
    };
  }, []);

  return {
    touch,
    phone,
    /** Turn the player 90° ourselves: a phone held upright whose screen didn't turn. */
    rotated: phone && portrait && turn,
    canTurn: phone && portrait,
    toggleTurn: () => setTurn((v) => !v),
  };
}
