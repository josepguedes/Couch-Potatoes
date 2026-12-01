/**
 * The Couch Potatoes mascot: a cool potato in sunglasses. One drawing shared by the favicon,
 * the loader and the little potatoes inside posters, on a transparent background.
 * `public/favicon.svg` is this same drawing; a test keeps the two identical. Plain shapes
 * and flat colours only, so it stays readable at 16 px and can be inlined any number of times.
 *
 * Classes the loader animates: `cp-shades` (pushed up the nose), `cp-glint` (shine on the
 * lenses) and `cp-sprout` (sway).
 */
/** Cropped tight around the drawing, so the potato fills its box. */
export const POTATO_VIEWBOX = '4 2 56 56';

export const POTATO_INNER = [
  // Sprout
  '<g class="cp-sprout"><path d="M30 15q-1-6 3-9" stroke="#5fae3c" stroke-width="2.4" fill="none" stroke-linecap="round"/><ellipse cx="38" cy="6" rx="5" ry="2.5" transform="rotate(-25 38 6)" fill="#7ed957"/><ellipse cx="26" cy="8.5" rx="4.2" ry="2.1" transform="rotate(30 26 8.5)" fill="#5fae3c"/></g>',
  // Lumpy body, a shaded side and a light patch
  '<path d="M6 37c-1-11 6-20 16-22 7-1.4 10 1.4 17 .8 9-.8 16 4.5 18 14 1.6 9-2.4 15-6 19-5 6-14 9-23 8C14 55 7 49 6 37Z" fill="#d9a35a"/><path d="M47 22c6 3 10 9 9 17-1 7-5 12-11 15 8-3 12-10 11-19-.5-5-4-10-9-13Z" fill="#a8742f" opacity=".5"/><ellipse cx="20" cy="23" rx="7" ry="3" transform="rotate(-20 20 23)" fill="#f0d19d" opacity=".65"/>',
  // Freckles
  '<circle cx="46" cy="47" r="1.4" fill="#9a6a30"/><circle cx="15" cy="46" r="1.2" fill="#9a6a30"/><circle cx="28" cy="52" r="1.1" fill="#9a6a30"/><circle cx="50" cy="31" r="1" fill="#9a6a30"/>',
  // Cheeks
  '<circle cx="13" cy="40" r="3.2" fill="#ef8f7a" opacity=".6"/><circle cx="51" cy="40" r="3.2" fill="#ef8f7a" opacity=".6"/>',
  // Sunglasses: they get pushed up the nose while loading
  '<g class="cp-shades"><path d="M8 29h48" stroke="#14110f" stroke-width="2.4" stroke-linecap="round"/><path d="M11 29h19v6a6 6 0 0 1-6 6h-7a6 6 0 0 1-6-6Z" fill="#14110f"/><path d="M34 29h19v6a6 6 0 0 1-6 6h-7a6 6 0 0 1-6-6Z" fill="#14110f"/><g class="cp-glint"><path d="M15 32l5-1.6M38 32l5-1.6" stroke="#fff" stroke-width="1.7" stroke-linecap="round" opacity=".75"/></g></g>',
  // Smirk
  '<path d="M22 46q10 7 20-1" stroke="#3b1d0c" stroke-width="2.4" fill="none" stroke-linecap="round"/>',
].join('');

/**
 * The Christmas mascot: the same potato in a Santa hat (the sprout is under it). The hat
 * sits in two groups: the outer one places it, the inner one (`cp-hat`) is what sways.
 * Taller frame, because the hat rises above the sprout's height.
 */
export const CHRISTMAS_VIEWBOX = '3 -3 58 60';

const SANTA_HAT = [
  '<g transform="translate(-1 -7.5)"><g class="cp-hat">',
  '<path d="M10 27C10 12 22 4 35 5c9 .8 14 6 17 13l4 9c1 2-1 3-3 2-8-3-18-5-26-5-7 0-13 1-17 3Z" fill="#d6362f"/>',
  '<path d="M41 7c6 1 10 5 12 11l-5-1c-1-4-4-7-7-10Z" fill="#a8231e" opacity=".55"/>',
  '<path d="M8 29.5Q32 18 56 28" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round"/>',
  '<path d="M12 32Q32 22 52 31" stroke="#dfe5ee" stroke-width="1.8" fill="none" stroke-linecap="round" opacity=".7"/>',
  '<circle cx="56.5" cy="29" r="4.2" fill="#fff"/><circle cx="55.3" cy="27.8" r="1.3" fill="#dfe5ee"/>',
  '</g></g>',
].join('');

export const CHRISTMAS_INNER =
  POTATO_INNER.replace(/<g class="cp-sprout">.*?<\/g>/, '') + SANTA_HAT;

/** Which drawing to show. */
export const potatoArt = (christmas: boolean) =>
  christmas
    ? { viewBox: CHRISTMAS_VIEWBOX, inner: CHRISTMAS_INNER }
    : { viewBox: POTATO_VIEWBOX, inner: POTATO_INNER };

/** The Christmas potato as an `<link rel="icon">` href. */
export const christmasFaviconHref = () =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${CHRISTMAS_VIEWBOX}">${CHRISTMAS_INNER}</svg>`,
  )}`;
