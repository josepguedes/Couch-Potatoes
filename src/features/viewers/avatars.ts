/**
 * Ready-made pictures: the mascot in twelve outfits. Plain shapes and flat colours, drawn here
 * so they need no download, stay sharp at any size and belong to us.
 */
const BODY =
  '<path d="M6 37c-1-11 6-20 16-22 7-1.4 10 1.4 17 .8 9-.8 16 4.5 18 14 1.6 9-2.4 15-6 19-5 6-14 9-23 8C14 55 7 49 6 37Z" fill="#d9a35a"/><path d="M47 22c6 3 10 9 9 17-1 7-5 12-11 15 8-3 12-10 11-19-.5-5-4-10-9-13Z" fill="#a8742f" opacity=".5"/><circle cx="46" cy="48" r="1.4" fill="#9a6a30"/><circle cx="15" cy="47" r="1.2" fill="#9a6a30"/><circle cx="28" cy="53" r="1.1" fill="#9a6a30"/>';
const SHINE =
  '<ellipse cx="20" cy="22" rx="7" ry="3" transform="rotate(-20 20 22)" fill="#f0d19d" opacity=".65"/>';
const CHEEKS =
  '<circle cx="13" cy="41" r="3.2" fill="#ef8f7a" opacity=".6"/><circle cx="51" cy="41" r="3.2" fill="#ef8f7a" opacity=".6"/>';
const SMILE =
  '<path d="M23 45q9 8 18 0" stroke="#3b1d0c" stroke-width="2.4" fill="none" stroke-linecap="round"/>';
const GRIN =
  '<path d="M22 43h20c0 7-4 10-10 10s-10-3-10-10Z" fill="#3b1d0c"/><path d="M24 43h16v2.6H24Z" fill="#fff"/><path d="M27 51q5-4 10 0-5 3-10 0Z" fill="#ef6f6c"/>';
const eye = (x: number) =>
  `<ellipse cx="${x}" cy="33" rx="5" ry="6" fill="#fff"/><circle cx="${x + 0.8}" cy="34" r="3" fill="#1d1512"/><circle cx="${x + 2}" cy="32.6" r="1.1" fill="#fff"/>`;
const EYES = eye(22) + eye(42);
const SPROUT =
  '<path d="M30 15q-1-6 3-9" stroke="#5fae3c" stroke-width="2.4" fill="none" stroke-linecap="round"/><ellipse cx="38" cy="6" rx="5" ry="2.5" transform="rotate(-25 38 6)" fill="#7ed957"/><ellipse cx="26" cy="8.5" rx="4.2" ry="2.1" transform="rotate(30 26 8.5)" fill="#5fae3c"/>';

type Drawing = { bg: string; glow: string; art: string };

const DRAWINGS = {
  cool: {
    bg: '#f2a93b',
    glow: '#ffd07a',
    art: `${SPROUT}${BODY}${SHINE}${CHEEKS}<path d="M8 29h48" stroke="#14110f" stroke-width="2.4" stroke-linecap="round"/><path d="M11 29h19v6a6 6 0 0 1-6 6h-7a6 6 0 0 1-6-6ZM34 29h19v6a6 6 0 0 1-6 6h-7a6 6 0 0 1-6-6Z" fill="#14110f"/><path d="M15 32l5-1.6M38 32l5-1.6" stroke="#fff" stroke-width="1.7" stroke-linecap="round" opacity=".75"/><path d="M22 47q10 7 20-1" stroke="#3b1d0c" stroke-width="2.4" fill="none" stroke-linecap="round"/>`,
  },
  cinema: {
    bg: '#e4573d',
    glow: '#ff8a66',
    art: `${SPROUT}${BODY}${SHINE}${CHEEKS}<path d="M7 27h50v4H7Z" fill="#fff"/><rect x="10" y="26" width="21" height="14" rx="3" fill="#fff"/><rect x="33" y="26" width="21" height="14" rx="3" fill="#fff"/><rect x="12.5" y="28.5" width="16" height="9" rx="1.6" fill="#e5383b"/><rect x="35.5" y="28.5" width="16" height="9" rx="1.6" fill="#1fa2d6"/><path d="M14.5 30.500h5M37.5 30.500h5" stroke="#fff" stroke-width="1.5" stroke-linecap="round" opacity=".7"/>${GRIN}`,
  },
  pirate: {
    bg: '#1f8a8a',
    glow: '#3fb8b2',
    art: `${BODY}${CHEEKS}${eye(42)}<path d="M8 27C10 15 20 9 33 10c12 .8 20 7 23 16-15-5-32-5-48 1Z" fill="#c9302c"/><circle cx="22" cy="18" r="1.8" fill="#fff"/><circle cx="33" cy="15.5" r="1.8" fill="#fff"/><circle cx="44" cy="18" r="1.8" fill="#fff"/><path d="M55 24l8-3-3 6 3 5-8-4Z" fill="#a8231e"/><path d="M9 28l44 10" stroke="#1d1512" stroke-width="1.8"/><path d="M15 29h14v5a7 7 0 0 1-14 0Z" fill="#1d1512"/>${GRIN}`,
  },
  ninja: {
    bg: '#b3263a',
    glow: '#e04a5a',
    art: `<path d="M55 24l9-6-2 8 5 5-10 1Z" fill="#23262f"/>${BODY.replace('#d9a35a', '#2b2f3a').replace('#a8742f', '#14161c')}<path d="M8 28c14-5 34-5 48 0 1 5 1 9 0 13-15 4-33 4-48 0-1-4-1-8 0-13Z" fill="#d9a35a"/>${EYES}<path d="M15 26l11 3M49 26l-11 3" stroke="#23262f" stroke-width="3" stroke-linecap="round"/>`,
  },
  astronaut: {
    bg: '#27327a',
    glow: '#4a58b8',
    art: `<circle cx="-3" cy="2" r="1.2" fill="#fff"/><circle cx="64" cy="-3" r="1.5" fill="#fff"/><circle cx="67" cy="14" r="1" fill="#fff"/><circle cx="-5" cy="22" r="1" fill="#fff"/><circle cx="32" cy="34" r="33" fill="#e8edf6"/><circle cx="32" cy="34" r="28.5" fill="#141b3d"/><g transform="translate(5.8 6.8) scale(.82)">${BODY}${SHINE}${CHEEKS}${EYES}${SMILE}</g><path d="M12 25a23 23 0 0 1 12-12" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round" opacity=".55"/><rect x="-4" y="28" width="6" height="13" rx="3" fill="#ff8a4c"/><rect x="62" y="28" width="6" height="13" rx="3" fill="#ff8a4c"/>`,
  },
  chef: {
    bg: '#3f9d6b',
    glow: '#6cc795',
    art: `${BODY}${CHEEKS}${EYES}<path d="M16 20c-9-3-8-15 2-15C20-3 30-7 36-2c8-4 17 2 14 9 6 3 4 12-3 13Z" fill="#fff"/><path d="M16 15h32v6.500q-16-4-32 0Z" fill="#e3e8ef"/><path d="M32 42c-3-3-9-2-12 2 5 3 9 2 12 0 3 2 7 3 12 0-3-4-9-5-12-2Z" fill="#4a2a14"/><path d="M28 49q4 3 8 0" stroke="#3b1d0c" stroke-width="2.2" fill="none" stroke-linecap="round"/>`,
  },
  royal: {
    bg: '#7d4bc9',
    glow: '#a97bec',
    art: `${BODY}${SHINE}${CHEEKS}${EYES}<path d="M15 27l-4-3M17 25l-2-4M49 27l4-3M47 25l2-4" stroke="#3b1d0c" stroke-width="1.8" stroke-linecap="round"/><path d="M14 17L11-1l11 8L32-5l10 12L53-1l-3 18q-18-5-36 0Z" fill="#ffcf4a"/><path d="M14 17l-.7-4.500q19-5 37.4 0L50 17q-18-5-36 0Z" fill="#e9a720"/><circle cx="32" cy="6.5" r="2.6" fill="#e5383b"/><circle cx="20" cy="9.5" r="1.9" fill="#36c3e0"/><circle cx="44" cy="9.5" r="1.9" fill="#36c3e0"/>${SMILE}`,
  },
  wizard: {
    bg: '#2f5fc4',
    glow: '#5b8cf0',
    art: `${BODY}${CHEEKS}${EYES}<path d="M14 40c5 4 10 3 18 1 8 2 13 3 18-1 1 13-8 22-18 25-10-3-19-12-18-25Z" fill="#eef1f6"/><path d="M26 46q6 4 12 0" stroke="#3b1d0c" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M12 21L29-10q2-3 6-1l5 3-5 2 15 26Z" fill="#4b2f9e"/><path d="M4 23q28-11 56 0 1 3-2 3-26-8-52 0-3 0-2-3Z" fill="#3a2280"/><path d="M29 6l1.2 2.6 2.8.4-2 2 .5 2.8-2.5-1.3-2.5 1.3.5-2.8-2-2 2.8-.4Z" fill="#ffcf4a"/><circle cx="38" cy="13" r="1.4" fill="#ffcf4a"/>`,
  },
  cat: {
    bg: '#e86a9b',
    glow: '#ff9dc0',
    art: `<path d="M11 24L8 3l17 10ZM53 24L56 3 39 13Z" fill="#d9a35a"/><path d="M13.5 18L12 8l8.5 5.500ZM50.5 18L52 8l-8.5 5.500Z" fill="#f59ab0"/>${BODY}${SHINE}${CHEEKS}${EYES}<path d="M29 41h6l-3 3.500Z" fill="#e35d7e"/><path d="M32 44q-1 5-7 4M32 44q1 5 7 4" stroke="#3b1d0c" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M2 39l10 2M2 47l10-2M62 39l-10 2M62 47l-10-2" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/>`,
  },
  gamer: {
    bg: '#1c9fc7',
    glow: '#55cbec',
    art: `${BODY}${SHINE}${CHEEKS}${EYES}<path d="M7 34C4 12 18 3 32 3s28 9 25 31" stroke="#20242e" stroke-width="5" fill="none" stroke-linecap="round"/><rect x="0" y="27" width="11" height="18" rx="5" fill="#20242e"/><rect x="53" y="27" width="11" height="18" rx="5" fill="#20242e"/><rect x="2.5" y="31" width="4" height="10" rx="2" fill="#7ed957"/><rect x="57.5" y="31" width="4" height="10" rx="2" fill="#7ed957"/><path d="M6 44q2 10 15 9" stroke="#20242e" stroke-width="2.4" fill="none" stroke-linecap="round"/><circle cx="22" cy="53" r="2.6" fill="#7ed957"/>${SMILE}`,
  },
  robot: {
    bg: '#5a6479',
    glow: '#8390ab',
    art: `<path d="M32 14V3" stroke="#d6dde9" stroke-width="2.6" stroke-linecap="round"/><circle cx="32" cy="1" r="4" fill="#ff5a5f"/>${BODY.replace(
      '#d9a35a',
      '#c3ccdb',
    )
      .replace('#a8742f', '#717d94')
      .replace(
        /#9a6a30/g,
        '#8b96ab',
      )}<rect x="10" y="25" width="44" height="17" rx="8.5" fill="#1a1f2b"/><rect x="17" y="29" width="9" height="9" rx="3" fill="#4be3ff"/><rect x="38" y="29" width="9" height="9" rx="3" fill="#4be3ff"/><path d="M23 48h18" stroke="#1a1f2b" stroke-width="5" stroke-linecap="round"/><path d="M27 46v4M32 46v4M37 46v4" stroke="#c3ccdb" stroke-width="1.4"/>`,
  },
  viking: {
    bg: '#c4722b',
    glow: '#eaa05c',
    art: `<path d="M13 19C2 18-4 9-1-3c3 7 9 10 16 11ZM51 19c11-1 17-10 14-22-3 7-9 10-16 11Z" fill="#f4ead6"/>${BODY}${CHEEKS}${EYES}<path d="M9 27C9 12 19 4 32 4s23 8 23 23q-23-8-46 0Z" fill="#8d99ae"/><path d="M8 28q24-9 48 0l-.6-5q-23-8-46.8 0Z" fill="#5c677d"/><path d="M29.5 4.200h5V29l-2.5 4-2.5-4Z" fill="#5c677d"/><path d="M13 42c6 2 12-2 19-1 7-1 13 3 19 1 0 12-9 19-19 19s-19-7-19-19Z" fill="#c8501e"/><path d="M26 47q6 4 12 0" stroke="#3b1d0c" stroke-width="2.2" fill="none" stroke-linecap="round"/>`,
  },
} satisfies Record<string, Drawing>;

export type AvatarId = keyof typeof DRAWINGS;
export const AVATAR_IDS = Object.keys(DRAWINGS) as AvatarId[];

export const isAvatarId = (v: unknown): v is AvatarId =>
  typeof v === 'string' && Object.hasOwn(DRAWINGS, v);

export const AVATAR_VIEWBOX = '7 7 82 82';

export function avatarInner(id: AvatarId): string {
  const { bg, glow, art } = DRAWINGS[id];
  return `<rect width="96" height="96" fill="${bg}"/><circle cx="48" cy="52" r="40" fill="${glow}" opacity=".55"/><g transform="translate(16 19)">${art}</g>`;
}

/** The drawing as a picture file, for the account's photo (which is uploaded like any other). */
export async function avatarFile(id: AvatarId, size = 256): Promise<File> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${AVATAR_VIEWBOX}">${avatarInner(id)}</svg>`;
  const img = new Image();
  img.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  canvas.getContext('2d')!.drawImage(img, 0, 0, size, size);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
  if (!blob) throw new Error('avatar: no picture');
  return new File([blob], `${id}.png`, { type: 'image/png' });
}

/**
 * Which picture each viewer uses, kept with the account (its metadata), so it is the same on
 * every device. Anyone can write to their own metadata: only names we know are used.
 */
export function readViewerAvatars(metadata: unknown): Record<string, AvatarId> {
  const saved = (metadata as { viewer_avatars?: unknown } | null | undefined)?.viewer_avatars;
  if (!saved || typeof saved !== 'object') return {};
  return Object.fromEntries(
    Object.entries(saved).filter((e): e is [string, AvatarId] => isAvatarId(e[1])),
  );
}

/** The new list to save: one viewer changed (null: back to initials), deleted viewers dropped. */
export function withViewerAvatar(
  all: Record<string, AvatarId>,
  viewerId: string,
  avatar: AvatarId | null,
  existing: string[],
): Record<string, AvatarId> {
  const kept = Object.entries(all).filter(([id]) => id !== viewerId && existing.includes(id));
  return Object.fromEntries(avatar ? [...kept, [viewerId, avatar]] : kept);
}
