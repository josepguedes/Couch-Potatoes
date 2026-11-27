import { POTATO_INNER, POTATO_VIEWBOX } from './potato';

/** The mascot, inlined. `className` sizes and animates it (e.g. `cp-potato`). */
export function PotatoLogo({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox={POTATO_VIEWBOX}
      aria-hidden
      className={className}
      // Our own constant (potato.ts), never user input.
      dangerouslySetInnerHTML={{ __html: POTATO_INNER }}
    />
  );
}
