import { onPhone } from '@/lib/phone';
import { heroImage, tmdbImage } from '@/lib/tmdb/images';
import type { MediaSummary } from '@/lib/tmdb/types';

/** A phone held upright shows the poster, which fits it; a backdrop would be cut to a strip. */
export function slideImage(m: MediaSummary) {
  const tall = onPhone && window.innerWidth < window.innerHeight && window.innerWidth < 768;
  const poster = tall ? tmdbImage(m.poster_path, 'w780') : undefined;
  return poster ? { src: poster } : heroImage(m);
}
