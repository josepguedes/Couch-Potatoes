import { useEffect, useState } from 'react';
import { useMovie, useTv } from '@/lib/tmdb/hooks';
import type { MediaKind, TitleLogo } from '@/lib/tmdb/types';

export type Logo = TitleLogo;

/** The title's own lettering: in the viewer's language if there is one, else in English. */
export function pickLogo(logos: Logo[] | undefined, lang: string): Logo | null {
  // TMDB doesn't make smaller copies of SVGs, and some are huge.
  const usable = (logos ?? []).filter((l) => l.file_path.endsWith('.png'));
  for (const wanted of [lang, 'en']) {
    const best = usable
      .filter((l) => l.iso_639_1 === wanted)
      .sort((a, b) => b.vote_average - a.vote_average)[0];
    if (best) return best;
  }
  return null;
}

/** `undefined` while it isn't known yet, `null` when the title has none. */
export function useTitleLogo(kind: MediaKind, id: number, lang: string): Logo | null | undefined {
  const movie = useMovie(kind === 'movie' ? id : null);
  const tv = useTv(kind === 'tv' ? id : null);
  const { data, isError } = kind === 'movie' ? movie : tv;
  if (isError) return null;
  return data && pickLogo(data.images?.logos, lang);
}

/** How bright the visible part of a picture is, from its RGBA bytes (0 black, 255 white). */
export function brightness(rgba: ArrayLike<number>): number {
  let sum = 0;
  let weight = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const alpha = rgba[i + 3]!;
    sum += (0.2126 * rgba[i]! + 0.7152 * rgba[i + 1]! + 0.0722 * rgba[i + 2]!) * alpha;
    weight += alpha;
  }
  return weight ? sum / weight : 255;
}

const measured = new Map<string, boolean>();

/** Lettering made for a white page can't be read here: true when it has to be turned white. */
export function useIsDark(src: string | undefined): boolean | undefined {
  const [known, setKnown] = useState<{ src: string; dark: boolean }>();
  useEffect(() => {
    if (!src || measured.has(src)) return;
    let gone = false;
    const done = (dark: boolean) => {
      measured.set(src, dark);
      if (!gone) setKnown({ src, dark });
    };
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 92;
        canvas.height = Math.max(1, Math.round((92 * img.naturalHeight) / img.naturalWidth));
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        done(brightness(ctx.getImageData(0, 0, canvas.width, canvas.height).data) < 70);
      } catch {
        done(false);
      }
    };
    img.onerror = () => done(false);
    img.src = src;
    return () => {
      gone = true;
    };
  }, [src]);
  if (!src) return undefined;
  return known?.src === src ? known.dark : measured.get(src);
}
