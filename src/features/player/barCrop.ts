import { useLayoutEffect, useState, type RefObject } from 'react';
import type { VideoFit } from './prefs';

/** Share of the picture that is a black bar on each side. */
export type Bars = { x: number; y: number };
type Size = { w: number; h: number };

/**
 * How much more to enlarge the video, over what CSS already does for `fit`, so the black bars
 * inside the picture end up outside the screen.
 */
export function barZoom(
  fit: VideoFit,
  bars: Bars | null | undefined,
  video: Size,
  box: Size,
): { x: number; y: number } | null {
  if (fit === 'fit' || !bars || (!bars.x && !bars.y)) return null;
  const w = 1 - 2 * bars.x;
  const h = 1 - 2 * bars.y;
  if (fit === 'stretch') return { x: 1 / w, y: 1 / h };
  if (!video.w || !video.h || !box.w || !box.h) return null;
  const covers = Math.max(box.w / video.w, box.h / video.h);
  const needed = Math.max(box.w / (video.w * w), box.h / (video.h * h));
  const zoom = needed / covers;
  return zoom > 1.001 ? { x: zoom, y: zoom } : null;
}

/** The CSS `scale` for the video, kept right when the window or the video changes. */
export function useBarZoom(
  video: RefObject<HTMLVideoElement | null>,
  fit: VideoFit,
  bars: Bars | null | undefined,
): string | undefined {
  const [sizes, setSizes] = useState<{ video: Size; box: Size } | null>(null);
  useLayoutEffect(() => {
    const el = video.current;
    if (!el || !bars) return;
    const measure = () =>
      setSizes({
        video: { w: el.videoWidth, h: el.videoHeight },
        box: { w: el.clientWidth, h: el.clientHeight },
      });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    el.addEventListener('resize', measure);
    return () => {
      watch.disconnect();
      el.removeEventListener('resize', measure);
    };
  }, [video, bars]);
  const zoom = sizes && barZoom(fit, bars, sizes.video, sizes.box);
  return zoom ? `${zoom.x} ${zoom.y}` : undefined;
}
