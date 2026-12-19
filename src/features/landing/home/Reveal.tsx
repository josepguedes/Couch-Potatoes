import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

/** Fades and lifts its content into place the first time it scrolls into view. */
export function Reveal({
  children,
  className = '',
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  /** Seconds to wait, so a row of cards can arrive one after the other. */
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Without IntersectionObserver (very old browsers) everything is simply shown.
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setSeen(true);
          io.disconnect();
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`cp-reveal ${seen ? 'is-in' : ''} ${className}`}
      style={{ '--d': `${delay}s` } as CSSProperties}
    >
      {children}
    </div>
  );
}
