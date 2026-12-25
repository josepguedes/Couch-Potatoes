import { Ambient } from '@/components/Ambient';
import { useShowcase } from './home/useShowcase';

/**
 * The background of every page of the site: the light of this week's film, still while the page
 * scrolls. On a phone it stays at the top of the page and fades out, clear of the browser's bars.
 */
export function SiteLight() {
  const feature = useShowcase()[0];
  return (
    <div
      aria-hidden
      className="phone:[mask-image:linear-gradient(#000_55%,transparent)] phone:[&>div]:absolute pointer-events-none absolute inset-x-0 top-0 -z-10 h-dvh"
    >
      <Ambient path={feature?.backdrop_path} />
    </div>
  );
}

/**
 * The same light behind the bar on top, cut to the bar's shape: the bar looks like the page itself
 * at any scroll, and what passes under it fades away instead of showing through.
 */
export function BarLight() {
  const feature = useShowcase()[0];
  return (
    <div
      aria-hidden
      className="bg-bg pointer-events-none absolute inset-x-0 top-0 -bottom-5 -z-10 [mask-image:linear-gradient(#000_calc(100%_-_1.25rem),transparent)] [clip-path:inset(0)]"
    >
      <Ambient path={feature?.backdrop_path} />
    </div>
  );
}
