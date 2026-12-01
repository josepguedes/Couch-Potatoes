import { useChristmas } from '@/features/christmas/christmas';
import { potatoArt } from './potato';

/**
 * The mascot, inlined (in a Santa hat at Christmas). `className` sizes and animates it
 * (e.g. `cp-potato`).
 */
export function PotatoLogo({ className = '' }: { className?: string }) {
  const art = potatoArt(useChristmas());
  return (
    <svg
      viewBox={art.viewBox}
      aria-hidden
      className={className}
      // Our own constants (potato.ts), never user input.
      dangerouslySetInnerHTML={{ __html: art.inner }}
    />
  );
}
