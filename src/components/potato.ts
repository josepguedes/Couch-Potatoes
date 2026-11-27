/**
 * The Couch Potatoes mascot: one drawing shared by the favicon, the loader and the little
 * potatoes inside posters, on a transparent background. `public/favicon.svg` is this same
 * drawing; a test keeps the two identical. Plain shapes and flat colours only, so it stays readable at
 * 16 px and can be inlined any number of times.
 *
 * Classes the loader animates: `cp-eyes` (blink) and `cp-sprout` (sway).
 */
/** Cropped tight around the drawing, so the potato fills its box. */
export const POTATO_VIEWBOX = '4 3 56 56';

export const POTATO_INNER = [
  // Sprout
  '<g class="cp-sprout"><path d="M33 18q-2-6 3-10" stroke="#5fae3c" stroke-width="2.4" fill="none" stroke-linecap="round"/>',
  '<ellipse cx="40" cy="8.5" rx="5.2" ry="2.6" transform="rotate(-25 40 8.5)" fill="#7ed957"/>',
  '<ellipse cx="28.5" cy="11" rx="4.4" ry="2.2" transform="rotate(30 28.5 11)" fill="#5fae3c"/></g>',
  // Lumpy body, with a light side, a shaded side and a few potato "eyes"
  '<path d="M10 37c-1-11 7-21 21-21 8 0 12 3 17 5 7 3 10 9 9 17-1 12-11 20-24 20C20 58 11 49 10 37Z" fill="#c9954f"/>',
  '<path d="M47 24c5 3 8 9 7 16-1 8-6 14-14 16 9-3 14-12 12-21-.6-4-2.5-8-5-11Z" fill="#a8742f" opacity=".55"/>',
  '<ellipse cx="22" cy="24" rx="7" ry="3.2" transform="rotate(-20 22 24)" fill="#e6c08a" opacity=".6"/>',
  '<circle cx="46" cy="47" r="1.5" fill="#8f6331"/><circle cx="17" cy="47" r="1.2" fill="#8f6331"/><circle cx="30" cy="53" r="1.1" fill="#8f6331"/>',
  // Cheeks
  '<circle cx="16" cy="40.5" r="3.4" fill="#ef8f7a" opacity=".6"/><circle cx="48.5" cy="40" r="3.4" fill="#ef8f7a" opacity=".6"/>',
  // Raised eyebrow over the right eye
  '<path d="M34.5 20.5q6-3.6 11.5.2" stroke="#3b1d0c" stroke-width="2.2" fill="none" stroke-linecap="round"/>',
  // Googly eyes looking sideways
  '<g class="cp-eyes"><circle cx="24" cy="31" r="7" fill="#fff" stroke="#3b1d0c" stroke-width="1.6"/><circle cx="40.5" cy="30" r="7.6" fill="#fff" stroke="#3b1d0c" stroke-width="1.6"/>',
  '<circle cx="26.6" cy="32.4" r="3.1" fill="#1a0f08"/><circle cx="43.4" cy="31.6" r="3.4" fill="#1a0f08"/>',
  '<circle cx="27.6" cy="31.2" r="1" fill="#fff"/><circle cx="44.5" cy="30.3" r="1.1" fill="#fff"/></g>',
  // Big grin with a buck tooth and a tongue
  '<path d="M21 41.5q11 13 22 0z" fill="#3b1d0c"/>',
  '<ellipse cx="35" cy="47.4" rx="3.6" ry="2" fill="#ef6b7b"/>',
  '<rect x="30" y="41.3" width="3.6" height="3.6" rx=".8" fill="#fff"/>',
].join('');
