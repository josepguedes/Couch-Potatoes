const BASE = 'https://image.tmdb.org/t/p/';

export type PosterSize = 'w185' | 'w342' | 'w500' | 'w780';
export type BackdropSize = 'w780' | 'w1280' | 'original';
export type ProfileSize = 'w185' | 'h632';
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
