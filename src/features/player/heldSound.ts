import { useCallback, useRef, useState, type RefObject } from 'react';

/**
 * An iPhone stops a video that gets its sound without a tap: the video goes on in silence and
 * the viewer is asked for one. That silence isn't their choice, so it must not be remembered.
 */
export function useHeldSound(videoRef: RefObject<HTMLVideoElement | null>) {
  const held = useRef(false);
  const [soundOff, setSoundOff] = useState(false);

  /** After giving the video its sound: plays on in silence if the browser refuses it. */
  const checkSound = useCallback(() => {
    const el = videoRef.current;
    el?.play().catch((err: unknown) => {
      if ((err as Error).name !== 'NotAllowedError') return;
      held.current = true;
      setSoundOff(true);
      el.muted = true;
      void el.play().catch(() => {});
    });
  }, [videoRef]);

  /** Called from a tap. */
  const soundOn = useCallback(() => {
    held.current = false;
    setSoundOff(false);
    const el = videoRef.current;
    if (!el) return;
    el.muted = false;
    void el.play().catch(() => {});
  }, [videoRef]);

  /** True while the silence is the browser's; the viewer unmuting any other way ends it. */
  const isHeld = useCallback(() => {
    if (held.current && videoRef.current && !videoRef.current.muted) {
      held.current = false;
      setSoundOff(false);
    }
    return held.current;
  }, [videoRef]);

  return { soundOff, soundOn, checkSound, isHeld };
}
