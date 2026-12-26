import { detectPhone, inDesktopApp, inMobileApp, inTvApp } from './desktop';

/** Open on a phone or tablet (in the browser or from the home screen); never in the desktop app. */
export const onPhone =
  !inDesktopApp &&
  !inTvApp &&
  typeof navigator !== 'undefined' &&
  (inMobileApp || detectPhone(navigator.userAgent, navigator.maxTouchPoints) !== null);

/**
 * Marks the page, so the `phone:` styles apply here and nowhere else: a small window on a
 * computer, or the desktop app, keeps its own look.
 */
export function markPhone(): void {
  if (!onPhone) return;
  document.documentElement.classList.add('on-phone');
  noZoom();
}

/** An app doesn't zoom: not with two fingers, a double tap, or by touching a text box. */
function noZoom(): void {
  document
    .querySelector('meta[name=viewport]')
    ?.setAttribute(
      'content',
      'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover',
    );
  // Safari pays no attention to the above for two fingers.
  const stop = (e: Event) => e.preventDefault();
  for (const type of ['gesturestart', 'gesturechange'])
    document.addEventListener(type, stop, { passive: false });
}
