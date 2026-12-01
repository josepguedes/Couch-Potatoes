import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Renders its children once it is near the screen (and keeps them after). A long page then
 * asks for the rows at the bottom only when someone scrolls toward them, instead of all
 * at once on arrival. `minHeight` holds the space so the page doesn't jump.
 */
export function LazyMount({
  children,
  minHeight = '18rem',
  margin = '700px',
}: {
  children: ReactNode;
  minHeight?: string;
  /** How far ahead of the screen to start. */
  margin?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    const el = box.current;
    if (near || !el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin: `${margin} 0px` },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [near, margin]);

  return near ? <>{children}</> : <div ref={box} aria-hidden style={{ minHeight }} />;
}
