import { useEffect, useState } from 'react';
import { useI18n } from '@/i18n/i18n';
import { useImagesReady } from '@/lib/preload';
import type { MediaKind } from '@/lib/tmdb/types';
import { useIsDark, useTitleLogo } from './titleLogo';

/** Every logo gets about the same area: a wide one is lower, a square one is taller. */
const AREA = 42_000;
/** The page is never without a name for longer than this: ours stands in for a slow logo. */
const PATIENCE_MS = 500;
/** Already named in our letters: not blank again when the whole page takes its place. */
const named = new Set<string>();

/** The name of a title in its own lettering, or in ours when it has none. */
export function TitleArt({ kind, id, name }: { kind: MediaKind; id: number; name: string }) {
  const { lang } = useI18n();
  const logo = useTitleLogo(kind, id, lang);
  const src = logo ? `https://image.tmdb.org/t/p/w500${logo.file_path}` : undefined;
  const dark = useIsDark(src?.replace('/w500/', '/w92/'));
  const loaded = useImagesReady([src]);
  const key = `${kind}/${id}`;
  const [late, setLate] = useState(() => named.has(key));
  useEffect(() => {
    const timer = setTimeout(() => {
      named.add(key);
      setLate(true);
    }, PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [key]);

  if (logo && src && loaded && dark !== undefined) {
    const width = Math.min(460, Math.sqrt(AREA * logo.aspect_ratio));
    return (
      <h1 className="phone:max-md:justify-center flex min-h-28 items-end lg:min-h-36">
        <img
          src={src}
          alt={name}
          style={{ width: `${width / 16}rem`, aspectRatio: logo.aspect_ratio }}
          className={`max-w-full animate-[cp-appear_.5s_cubic-bezier(.22,1,.36,1)] object-contain object-left drop-shadow-[0_4px_24px_rgb(0_0_0/.45)] ${dark ? 'brightness-0 invert' : ''}`}
        />
      </h1>
    );
  }
  if (logo !== null && !late)
    return (
      <h1 className="h-28 lg:h-36">
        <span className="sr-only">{name}</span>
      </h1>
    );
  return (
    <h1 className="phone:max-md:justify-center phone:max-md:text-4xl flex min-h-28 items-end text-5xl leading-[1.02] font-semibold tracking-[-0.035em] text-balance lg:min-h-36 lg:text-7xl">
      <span className="line-clamp-3 animate-[cp-appear_.5s_ease-out] pb-1">{name}</span>
    </h1>
  );
}
