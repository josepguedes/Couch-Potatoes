/**
 * What the app and the television say to each other, and how. They meet on a live channel of the
 * site; anyone could listen to one, and a film's link can carry a key of the account it comes
 * from, so everything is encrypted with a key made from the code on the television's screen.
 * public/tv.js speaks the same language: change one and the other has to follow.
 */
import type { Cue, Timing } from '@/features/player/subtitles';

/** No letters or numbers that look alike on a screen across the room. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
export const CODE_LENGTH = 8;

/** The code as typed (spaces, dash, small letters) → as made; null when it can't be one. */
export function readCode(typed: string): string | null {
  const code = typed.toUpperCase().replace(/[\s-]/g, '');
  return code.length === CODE_LENGTH && [...code].every((c) => ALPHABET.includes(c)) ? code : null;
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
  /** How much was watched, 0 to 1. */
  done?: number;
  on?: boolean;
  act: string;
};
export type TvRow = { name: string; shape: 'poster' | 'wide' | 'button'; items: TvItem[] };
export type TvPage = {
  id: string;
  title: string;
  meta?: string;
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
  | { t: 'key'; key: TvKey }
  /** `audio`: the place of the track in the file; -1 when it isn't known. */
  | { t: 'load'; id: number; url: string; at: number; title: string; sub: string; audio: number }
  | { t: 'cues'; cues: [number, number, string][] }
  | { t: 'play' | 'pause' | 'stop' }
  | { t: 'seek'; to: number };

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
