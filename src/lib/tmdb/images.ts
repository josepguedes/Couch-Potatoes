const BASE = 'https://image.tmdb.org/t/p/';

export type PosterSize = 'w185' | 'w342' | 'w500' | 'w780';
export type BackdropSize = 'w780' | 'w1280' | 'original';
export type ProfileSize = 'w185' | 'w276_and_h350_face' | 'h632';
export type LogoSize = 'w92' | 'w154';

export function tmdbImage(
  path: string | null | undefined,
  size: PosterSize | BackdropSize | ProfileSize | LogoSize | 'w300',
): string | undefined {
  return path ? `${BASE}${size}${path}` : undefined;
}

/** srcSet for posters so phones get small files and TVs get sharp ones. */
export function posterSrcSet(path: string | null | undefined): string | undefined {
  if (!path) return undefined;
  return `${BASE}w185${path} 185w, ${BASE}w342${path} 342w, ${BASE}w500${path} 500w`;
}

// ─── Exactly as shown (same srcset + sizes), for preloading ──────────────────

export const POSTER_SIZES = '(min-width: 1800px) 240px, (min-width: 1024px) 180px, 140px';

/** A poster as a card shows it. */
export function posterImage(item: { poster_path: string | null }) {
  const src = tmdbImage(item.poster_path, 'w342');
  return src ? { src, srcSet: posterSrcSet(item.poster_path), sizes: POSTER_SIZES } : null;
}

/** A picture as wide as the screen. Never the original: those are 4K files of a few MB. */
export function heroImage(item: { backdrop_path: string | null } | undefined) {
  const p = item?.backdrop_path;
  if (!p) return null;
  return {
    src: `${BASE}w1280${p}`,
    srcSet: `${BASE}w780${p} 780w, ${BASE}w1280${p} 1280w, ${BASE}w1920_and_h1080_multi_faces${p} 1920w`,
    sizes: '100vw',
  };
}
