/** Plain text pages (privacy, safety, terms): each section is a title, an optional paragraph and bullets. */
export type InfoKind = 'privacy' | 'safety' | 'terms';
export type InfoSection = {
  id: string;
  icon: string;
  paragraph?: boolean;
  bullets?: number;
  /** 'no' draws crosses: a list of things we do not do. */
  tone?: 'yes' | 'no';
};

export const INFO: Record<InfoKind, InfoSection[]> = {
  privacy: [
    { id: 's1', icon: '🗂️', paragraph: true, bullets: 4 },
    { id: 's2', icon: '🚫', bullets: 3, tone: 'no' },
    { id: 's3', icon: '🤝', paragraph: true, bullets: 4 },
    { id: 's4', icon: '💻', paragraph: true },
    { id: 's5', icon: '🎛️', bullets: 3 },
    { id: 's6', icon: '💬', paragraph: true },
  ],
  safety: [
    { id: 's1', icon: '🔐', bullets: 4 },
    { id: 's2', icon: '⬇️', bullets: 2 },
    { id: 's3', icon: '🔗', paragraph: true, bullets: 3 },
    { id: 's4', icon: '🌍', paragraph: true, bullets: 3 },
    { id: 's5', icon: '🚩', paragraph: true },
  ],
  terms: [
    { id: 's1', icon: '🏠', bullets: 2 },
    { id: 's2', icon: '👤', bullets: 2 },
    { id: 's3', icon: '🎬', bullets: 3 },
    { id: 's4', icon: '🚪', paragraph: true },
  ],
};
