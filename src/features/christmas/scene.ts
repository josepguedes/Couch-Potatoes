/**
 * The Christmas artwork, drawn as SVG: a snowy night for the home banner and the string of
 * bulbs under the top bar. Used as backgrounds, so they add nothing to the page's layout.
 */

/** The same picture every time (no Math.random). */
function random(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

const BULBS = ['#ff5a5a', '#ffd24d', '#4fe08b', '#5ab0ff'];

function pine(x: number, base: number, h: number, color: string, lights: boolean, seed: number) {
  const w = h * 0.62;
  const next = random(seed);
  let out = `<rect x="${x - h * 0.035}" y="${base - h * 0.1}" width="${h * 0.07}" height="${h * 0.12}" fill="#3a2418"/>`;
  // Three overlapping tiers, each with a little snow on its shoulders.
  for (const [top, bottom, spread] of [
    [1, 0.52, 0.55],
    [0.76, 0.28, 0.78],
    [0.52, 0.07, 1],
  ] as const) {
    const ty = base - h * top;
    const by = base - h * bottom;
    const half = (w * spread) / 2;
    out += `<path d="M${x} ${ty}L${x + half} ${by}Q${x} ${by + h * 0.05} ${x - half} ${by}Z" fill="${color}"/>`;
    out += `<path d="M${x} ${ty}L${x + half * 0.34} ${ty + (by - ty) * 0.34}Q${x} ${ty + (by - ty) * 0.26} ${x - half * 0.34} ${ty + (by - ty) * 0.34}Z" fill="#eaf4ff" opacity="0.85"/>`;
  }
  if (lights) {
    for (let i = 0; i < 11; i++) {
      const t = 0.18 + next() * 0.66;
      const px = x + (next() - 0.5) * w * (1 - t) * 0.95;
      const py = base - h * t;
      const c = BULBS[i % BULBS.length]!;
      out += `<circle cx="${px}" cy="${py}" r="${h * 0.045}" fill="${c}" opacity="0.28"/><circle cx="${px}" cy="${py}" r="${h * 0.019}" fill="${c}"/>`;
    }
    const sy = base - h - h * 0.02;
    const r = h * 0.075;
    const star = Array.from({ length: 10 }, (_, i) => {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const d = i % 2 ? r * 0.45 : r;
      return `${x + Math.cos(a) * d},${sy + Math.sin(a) * d}`;
    }).join(' ');
    out += `<circle cx="${x}" cy="${sy}" r="${r * 2}" fill="#ffd24d" opacity="0.22"/><polygon points="${star}" fill="#ffdc6b"/>`;
  }
  return out;
}

/** 1200 × 320: the left side stays quiet for the words, the trees stand on the right. */
export function winterScene(): string {
  const next = random(11);
  const stars = Array.from({ length: 70 }, () => {
    const r = 0.6 + next() * 1.4;
    return `<circle cx="${next() * 1200}" cy="${next() * 190}" r="${r}" fill="#fff" opacity="${0.25 + next() * 0.6}"/>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="320" viewBox="0 0 1200 320" preserveAspectRatio="xMaxYMax slice">
<defs><linearGradient id="sky" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b0f1d"/><stop offset="0.45" stop-color="#14173a"/><stop offset="1" stop-color="#0b2a3a"/></linearGradient>
<radialGradient id="glow"><stop offset="0" stop-color="#fff4cf" stop-opacity="0.55"/><stop offset="1" stop-color="#fff4cf" stop-opacity="0"/></radialGradient></defs>
<rect width="1200" height="320" fill="url(#sky)"/>${stars}
<circle cx="1085" cy="70" r="90" fill="url(#glow)"/><circle cx="1085" cy="70" r="30" fill="#fff2c4"/><circle cx="1096" cy="62" r="27" fill="#14213c" opacity="0.9"/>
<path d="M0 262Q180 225 370 258T760 240Q960 205 1200 238V320H0Z" fill="#8fb3d9" opacity="0.35"/>
${pine(690, 262, 92, '#12443a', false, 3)}${pine(745, 258, 122, '#0f3d33', false, 4)}${pine(1150, 252, 118, '#12443a', false, 5)}
<path d="M0 292Q250 252 520 288Q790 322 960 268Q1080 236 1200 270V320H0Z" fill="#cfe3f7"/>
${pine(868, 283, 190, '#1b6b45', true, 21)}${pine(985, 270, 138, '#17603d', true, 8)}${pine(1078, 280, 104, '#1b6b45', true, 15)}
<path d="M0 312Q300 288 620 310T1200 298V320H0Z" fill="#f1f8ff"/>
</svg>`;
}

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
