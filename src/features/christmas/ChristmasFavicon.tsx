import { useEffect } from 'react';
import { christmasFaviconHref } from '@/components/potato';
import { useChristmas } from './christmas';

/** The browser tab wears the Santa hat while Christmas is on, on every page (public or signed in). */
export function ChristmasFavicon() {
  const christmas = useChristmas();
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link || !christmas) return;
    const original = link.href;
    link.href = christmasFaviconHref();
    return () => void (link.href = original);
  }, [christmas]);
  return null;
}
