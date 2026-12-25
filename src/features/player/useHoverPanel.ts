import { useCallback, useEffect, useRef, useState } from 'react';

/** Time to cross from the button to the panel without it closing on the way. */
const LEAVE_MS = 350;

/**
 * A panel that opens when the pointer reaches its button and closes a moment after leaving both.
 * A click keeps it open until the next click, or until it is closed.
 */
export function useHoverPanel() {
  const [open, setOpen] = useState(false);
  const pinned = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const enter = useCallback(() => {
    clearTimeout(timer.current);
    setOpen(true);
  }, []);
  const leave = useCallback(() => {
    clearTimeout(timer.current);
    if (!pinned.current) timer.current = setTimeout(() => setOpen(false), LEAVE_MS);
  }, []);
  const close = useCallback(() => {
    clearTimeout(timer.current);
    pinned.current = false;
    setOpen(false);
  }, []);
  const toggle = useCallback(() => {
    clearTimeout(timer.current);
    pinned.current = !pinned.current;
    setOpen(pinned.current);
  }, []);
  return { open, enter, leave, close, toggle };
}
