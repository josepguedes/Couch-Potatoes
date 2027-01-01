/*
 * A card for a channel the addon has no picture of: its logo (the addon's, else one found in the
 * public collection of TV logos) drawn in the middle of the same dark purple as the addon's own
 * covers, so that it fills the card like the others.
 */
const COLLECTION = 'https://raw.githubusercontent.com/tv-logo/tv-logos/main/countries';

/** Channels the collection names differently (RTP 3 is now RTP Notícias). */
const ALIASES: Record<string, string> = { 'rtp-3': 'rtp-noticias' };

/** `SPORT TV 1 HD` is `sport-tv-1`: no quality, no copy number, no accents. */
export function slugOf(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
    .replace(/\b(4k|uhd|fhd|hd|sd|hevc|backup)\b/gi, ' ')
    .replace(/\+/g, ' plus ')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Where the logo of this channel may be, most likely first. */
export function logoLinks(name: string, own?: string | null): string[] {
  const slug = slugOf(name);
  if (!slug) return own ? [own] : [];
  const found = `${COLLECTION}/portugal/${ALIASES[slug] ?? slug}-pt.png`;
  // The addon's logo when it is one; when it is only the name written out, the collection first.
  return own && !/placehold\.co/i.test(own) ? [own, found] : own ? [found, own] : [found];
}

const made = new Map<string, Promise<string | null>>();

const load = (src: string) =>
  new Promise<HTMLImageElement | null>((done) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = src;
  });

/** The card as a picture to show, or null when no logo was found. */
export function logoCard(name: string, own?: string | null): Promise<string | null> {
  const key = `${name}|${own ?? ''}`;
  let card = made.get(key);
  if (!card) {
    card = (async () => {
      for (const src of logoLinks(name, own)) {
        const logo = await load(src);
        if (!logo?.naturalWidth) continue;
        const [w, h] = [1000, 650];
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const c = canvas.getContext('2d');
        if (!c) return null;
        const glow = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.6);
        glow.addColorStop(0, '#3a2f9c');
        glow.addColorStop(0.45, '#1a1150');
        glow.addColorStop(1, '#0a0614');
        c.fillStyle = glow;
        c.fillRect(0, 0, w, h);
        const scale = Math.min((w * 0.6) / logo.naturalWidth, (h * 0.45) / logo.naturalHeight);
        const [lw, lh] = [logo.naturalWidth * scale, logo.naturalHeight * scale];
        c.drawImage(logo, (w - lw) / 2, (h - lh) / 2, lw, lh);
        try {
          return canvas.toDataURL('image/jpeg', 0.9);
        } catch {
          return null;
        }
      }
      return null;
    })();
    made.set(key, card);
  }
  return card;
}
