/**
 * The Christmas artwork, drawn as SVG: the string of bulbs under the top bar. Used as a
 * background, so it adds nothing to the page's layout.
 */

const BULBS = ['#ff5a5a', '#ffd24d', '#4fe08b', '#5ab0ff'];

/**
 * One repeat (120 × 26) of the string of lights: a drooping wire and its bulbs. `which`
 * draws every other bulb, so the two halves can twinkle in turn.
 */
export function lightsTile(which: 0 | 1): string {
  const bulbs = [
    { x: 15, y: 7.5 },
    { x: 45, y: 7.5 },
    { x: 75, y: 7.5 },
    { x: 105, y: 7.5 },
  ];
  const lit = bulbs
    .map((b, i) => ({ ...b, color: BULBS[i]! }))
    .filter((_, i) => i % 2 === which)
    .map(
      (b) =>
        `<ellipse cx="${b.x}" cy="${b.y + 8}" rx="8" ry="9" fill="${b.color}" opacity="0.28"/><rect x="${b.x - 2}" y="${b.y}" width="4" height="4" rx="1" fill="#5d6b62"/><ellipse cx="${b.x}" cy="${b.y + 8.5}" rx="3.6" ry="5" fill="${b.color}"/><ellipse cx="${b.x - 1.2}" cy="${b.y + 6.8}" rx="0.9" ry="1.6" fill="#fff" opacity="0.8"/>`,
    )
    .join('');
  // The wire only on the first layer: drawn twice it would look heavier as they blink.
  const wire =
    which === 0
      ? '<path d="M0 2Q15 12 30 2T60 2T90 2T120 2" fill="none" stroke="#3f5a4a" stroke-width="1.6"/>'
      : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="26" viewBox="0 0 120 26">${wire}${lit}</svg>`;
}

export const svgUrl = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
