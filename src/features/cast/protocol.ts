/**
 * What the app and the television say to each other, and how. They meet on a live channel of the
 * site; anyone could listen to one, and a film's link can carry a key of the account it comes
 * from, so everything is encrypted with a key made from the code on the television's screen.
 * public/tv.js speaks the same language: change one and the other has to follow.
 */
import type { Cue, Timing } from '@/features/player/subtitles';

/** No letters or numbers that look alike on a screen across the room. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
export const CODE_LENGTH = 8;

/** The code as typed (spaces, dash, small letters) → as made; null when it can't be one. */
export function readCode(typed: string): string | null {
  const code = typed.toUpperCase().replace(/[\s-]/g, '');
  return code.length === CODE_LENGTH && [...code].every((c) => CODE_ALPHABET.includes(c))
    ? code
    : null;
}

export type Secret = { topic: string; key: CryptoKey };

/** Slow on purpose: the code is short, and this makes guessing it hopeless. */
export async function secretOf(code: string): Promise<Secret> {
  const text = new TextEncoder();
  const base = await crypto.subtle.importKey('raw', text.encode(code), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: text.encode('couch-potatoes-tv'),
      iterations: 150_000,
    },
    base,
    512,
  );
  const topic = [...new Uint8Array(bits, 0, 16)].map((b) => b.toString(16).padStart(2, '0'));
  const key = await crypto.subtle.importKey('raw', bits.slice(32), 'AES-GCM', false, [
    'encrypt',
    'decrypt',
  ]);
  return { topic: `tv-${topic.join('')}`, key };
}

const toBase64 = (bytes: Uint8Array) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192)
    s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
};

export async function seal(key: CryptoKey, message: unknown): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(JSON.stringify(message));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data));
  const all = new Uint8Array(12 + sealed.length);
  all.set(iv);
  all.set(sealed, 12);
  return toBase64(all);
}

export async function unseal(key: CryptoKey, text: string): Promise<unknown> {
  const all = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  const data = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: all.slice(0, 12) },
    key,
    all.slice(12),
  );
  return JSON.parse(new TextDecoder().decode(data)) as unknown;
}

/** The channel takes messages of a limited size, and a film's subtitles are larger. */
const PART = 60_000;
export type Part = { id: string; i: number; n: number; d: string };

export function split(text: string, id: string): Part[] {
  const n = Math.max(1, Math.ceil(text.length / PART));
  return Array.from({ length: n }, (_, i) => ({
    id,
    i,
    n,
    d: text.slice(i * PART, (i + 1) * PART),
  }));
}

/** Puts the parts of each message together again; gives the text once the last one is in. */
export function joiner(): (p: Part) => string | null {
  const open = new Map<string, string[]>();
  return (p) => {
    const have = open.get(p.id) ?? [];
    have[p.i] = p.d;
    open.set(p.id, have);
    if (Object.keys(have).length < p.n) {
      if (open.size > 8) open.delete(open.keys().next().value!);
      return null;
    }
    open.delete(p.id);
    return have.join('');
  };
}

export type TvKey = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back';

/** `act` comes back when it is chosen. */
export type TvItem = {
  text: string;
  sub?: string;
  image?: string;
  /** A button's drawing, 24 by 24, filled. */
  icon?: string;
  /** The button most people want: in the colour of the app. */
  main?: boolean;
  /** Only its drawing, in a circle; its name is under it while the light is there. */
  round?: boolean;
  /** Away from the buttons before it, at the other end. */
  apart?: boolean;
  /** A few words on its picture. */
  badge?: string;
  /** What it is about, in a line or two. */
  about?: string;
  /** Not out yet. */
  locked?: boolean;
  /** What is chosen now, at the other end of its line. */
  value?: string;
  /** Being worked on: its drawing turns. */
  busy?: boolean;
  /** Only to be read: the light goes past it. */
  still?: boolean;
  /** How much was watched, 0 to 1. */
  done?: number;
  /** Watched to the end. */
  seen?: boolean;
  on?: boolean;
  /** Empty: there is nothing to choose, only to read. */
  act: string;
};
export type TvRow = {
  /** Also what tells the rows of a page apart, without a `key`: the light stays on the same one. */
  name: string;
  key?: string;
  /** `rank`: posters with their number; `scene`: wide with the words over the picture; `seg`:
   *  one thing at a time out of a few; `tabs`: the parts of a page; `grid`: a line of a grid of
   *  episodes; `episode`, `choice` and `menu`: one line of a list over the film; `head`: the top of
   *  that list, which stays in sight. */
  shape:
    | 'poster'
    | 'rank'
    | 'wide'
    | 'scene'
    | 'button'
    | 'seg'
    | 'face'
    | 'tabs'
    | 'grid'
    | 'cast'
    | 'fact'
    | 'episode'
    | 'choice'
    | 'menu'
    | 'head';
  /** At the other end of the line of its name. */
  note?: string;
  /** Where the light begins in it. */
  from?: number;
  /** Shown together with the row above. */
  join?: boolean;
  /** Its things take the whole width, each the same. */
  fill?: boolean;
  /** The lines of a keyboard: small, and one right under the other. */
  small?: boolean;
  items: TvItem[];
};
export type TvTab = {
  icon?: string;
  image?: string;
  text: string;
  on: boolean;
  home?: boolean;
  /** At the bottom, away from the others. */
  foot?: boolean;
  act: string;
};
/** What is on the screen while a film opens. */
export type TvOpening = {
  id: string;
  title: string;
  sub?: string;
  logo?: string;
  dark?: boolean;
  image?: string;
};
export type TvPage = {
  id: string;
  /** A title over its picture, the same with the bar on the side, or who is watching. Over the
   *  film: its buttons under the time, or a list on the right. */
  look?: 'title' | 'hero' | 'who' | 'controls' | 'sheet';
  /** A wider list: it has pictures. */
  wide?: boolean;
  /** The row (its key) where the light begins. */
  from?: string;
  title: string;
  /** The title in its own lettering, in its place; `dark` lettering is turned white. */
  logo?: string;
  dark?: boolean;
  /** Whether it has its own lettering isn't known yet: no name is better than one that changes. */
  naming?: boolean;
  /** The sections of the app, on the left: a drawing or a face each. */
  side?: TvTab[];
  /** The mascot over them, when it isn't the usual one. */
  mark?: string;
  /** The rest is on its way. */
  loading?: boolean;
  meta?: string;
  /** From what age, next to `meta`. */
  age?: string;
  about?: string;
  image?: string;
  back: boolean;
  rows: TvRow[];
};

export type ToTv =
  | { t: 'hello' }
  /** The app is leaving: back to the code. */
  | { t: 'bye' }
  | { t: 'page'; page: TvPage }
  /** Choices over the film (null: put away), with their own acts. */
  | { t: 'panel'; page: TvPage | null }
  | { t: 'opening'; film: TvOpening | null }
  /** Something to say for a moment. */
  | { t: 'say'; text: string }
  | { t: 'key'; key: TvKey }
  /** `audio`: the place of the track in the file; -1 when it isn't known. */
  | { t: 'load'; id: number; url: string; at: number; title: string; sub: string; audio: number }
  | { t: 'cues'; cues: [number, number, string][]; look: CueLook }
  | { t: 'play' | 'pause' | 'stop' }
  | { t: 'seek'; to: number }
  /** How the picture takes the screen. */
  | { t: 'fit'; fit: 'fit' | 'fill' | 'stretch' };

/** How the subtitles are written, as chosen in the player. */
export type CueLook = { size: 's' | 'm' | 'l' | 'xl'; box: boolean };

export type FromTv = TvState | { t: 'choice'; act: string };

export type TvState = {
  t: 'state';
  /** It has a page to show. */
  page: boolean;
  /** The `load` it is about; 0 when nothing was loaded. */
  id: number;
  time: number;
  duration: number;
  paused: boolean;
  ended: boolean;
  started: boolean;
  /** Why it doesn't play: the file, or that the television wants OK pressed first. */
  error: 'media' | 'press' | null;
  /** How many times it stopped to wait for the line. */
  waits?: number;
};

/** The lines at the video's own times (speed, delay and cuts applied): the television only shows. */
export function atVideoTimes(cues: Cue[], timing: Timing, delay = 0): [number, number, string][] {
  const place = (t: number) => {
    const plain = t * timing.scale;
    const part = timing.parts?.findLast((p) => p.from <= plain + p.offset);
    return Math.round((plain + (part?.offset ?? timing.offset) + delay) * 100) / 100;
  };
  return cues.map((c) => [place(c.start), place(c.end), c.text]);
}
