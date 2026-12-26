/**
 * The television being used, if any. It outlives the player, so the next episode goes to the
 * same one. The television plays by itself: this only tells it what, and hears where it is.
 */
import type { RealtimeChannel } from '@supabase/supabase-js';
import { useSyncExternalStore } from 'react';
import { supabase } from '@/lib/supabase';
import { openLink } from '@/features/player/ondevice/link';
import { looksLikeErrorClip } from '@/features/player/ranking';
import {
  joiner,
  seal,
  secretOf,
  split,
  unseal,
  type CueLook,
  type FromTv,
  type Part,
  type Secret,
  type ToTv,
  type TvKey,
  type TvOpening,
  type TvPage,
} from './protocol';

export type TvPhase =
  | 'off'
  | 'connecting'
  /** Nobody answered with that code. */
  | 'notFound'
  /** Connected, with nothing sent yet. */
  | 'ready'
  | 'opening'
  /** The television wants a press of OK before it plays sound. */
  | 'press'
  | 'playing'
  /** None of the sources plays there. */
  | 'failed';

export type TvView = {
  phase: TvPhase;
  time: number;
  duration: number;
  paused: boolean;
  ended: boolean;
  /** Not heard from for a while. */
  quiet: boolean;
  /** The source it is playing: not always the first it was given. */
  href: string | null;
  /** How many times it stopped to wait for the line, with this source. */
  waits: number;
};

export type TvFilm = {
  title: string;
  sub: string;
  /** Links to try, best first: which files play depends on the television. */
  sources: string[];
  at: number;
  /** The audio track, in the first source only: another file has its own. */
  audio: number;
  runtimeMin?: number | null;
};

const OFF: TvView = {
  phase: 'off',
  time: 0,
  duration: 0,
  paused: false,
  ended: false,
  quiet: false,
  href: null,
  waits: 0,
};
const CODE = 'cp.tv.code';
const ANSWER_MS = 12_000;
/** A television that says nothing at all about a file for this long won't play it. */
const START_MS = 45_000;
const QUIET_MS = 12_000;

let view = OFF;
let channel: RealtimeChannel | null = null;
let secret: Secret | null = null;
/** In the app of the television itself: what is said goes straight to the page (public/tv.js). */
let here: ((message: ToTv) => void) | null = null;
/** The channel is open both ways. */
let joined = false;
let film: TvFilm | null = null;
let left: string[] = [];
/** The link the television has now. */
let now: string | null = null;
// From the clock, so a film sent before the app was closed isn't taken for this one.
let loadId = Date.now();
let cues: [number, number, string][] = [];
let look: CueLook = { size: 'm', box: false };
let page: TvPage | null = null;
let opening: TvOpening | null = null;
let heardAt = 0;
let startBy = 0;
let clock: ReturnType<typeof setInterval> | undefined;
/** Goes up with every connection: what an older one still had under way is ignored. */
let turn = 0;
let leaving: Promise<unknown> = Promise.resolve();

const listeners = new Set<() => void>();
function show(patch: Partial<TvView>) {
  view = { ...view, ...patch };
  listeners.forEach((l) => l());
}

export const lastCode = (): string => {
  try {
    return localStorage.getItem(CODE) ?? '';
  } catch {
    return '';
  }
};

async function tell(message: ToTv): Promise<void> {
  // Later, as over the network: neither side is in the middle of something when it hears.
  if (here) return void setTimeout(here, 0, message);
  // Kept here: the goodbye is sent after they are let go.
  const line = channel;
  if (!secret || !line || !joined) return;
  const parts = split(await seal(secret.key, message), crypto.randomUUID());
  for (const payload of parts) await line.send({ type: 'broadcast', event: 'to-tv', payload });
}

async function loadNext(): Promise<void> {
  const mine = turn;
  const href = left.shift();
  const id = ++loadId;
  now = href ?? null;
  if (!film || !href) {
    void tell({ t: 'pause' });
    return show({ phase: 'failed' });
  }
  startBy = Date.now() + START_MS;
  show({ phase: 'opening', ended: false });
  // Where the link ends, when it can be known: the address without the account's key in it.
  const url = await openLink(href).then(
    (l) => l.target,
    () => href,
  );
  if (mine !== turn || id !== loadId || !film) return;
  await tell({
    t: 'load',
    id,
    url,
    at: view.time,
    title: film.title,
    sub: film.sub,
    audio: href === film.sources[0] ? film.audio : -1,
  });
  await tell({ t: 'cues', cues, look });
  await tell({ t: 'fit', fit });
}

function hear(s: FromTv) {
  heardAt = Date.now();
  if (view.quiet) show({ quiet: false });
  if (view.phase === 'connecting' || view.phase === 'notFound') {
    show({ phase: 'ready' });
    void stayAwake();
  }
  if (s.t === 'choice') return choices.forEach((cb) => cb(s.act));
  if (page && !s.page) {
    void tell({ t: 'page', page });
    if (opening) void tell({ t: 'opening', film: opening });
  }
  // Its page was opened again: it has forgotten the film.
  if (film && now && s.id === 0 && view.phase === 'playing') {
    left.unshift(now);
    return void loadNext();
  }
  // About an earlier film, or a source already given up on.
  if (!film || s.id !== loadId || view.phase === 'failed') return;
  if (s.error === 'media') return void loadNext();
  if (s.error === 'press') return show({ phase: 'press' });
  if (!s.started) return;
  startBy = 0;
  // The service answered with its short "can't open this" clip instead of the film.
  if (now && looksLikeErrorClip(s.duration, film.runtimeMin, now)) return void loadNext();
  show({
    phase: 'playing',
    href: now,
    time: s.time,
    duration: s.duration,
    paused: s.paused,
    ended: s.ended,
    waits: s.waits ?? 0,
  });
}

/** Finds the television showing `code`. */
export async function connectTv(code: string): Promise<void> {
  disconnectTv();
  const mine = ++turn;
  show({ phase: 'connecting' });
  // The old connection is gone before a new one starts: both may have the same name.
  const [made] = await Promise.all([secretOf(code), leaving]);
  if (mine !== turn) return;
  secret = made;
  const join = joiner();
  const line = supabase.channel(made.topic, { config: { broadcast: { self: false } } });
  channel = line;
  line
    .on('broadcast', { event: 'from-tv' }, ({ payload }) => {
      const text = join(payload as Part);
      if (!text) return;
      unseal(made.key, text).then(
        (m) => {
          if (mine !== turn) return;
          if (view.phase === 'connecting') {
            try {
              localStorage.setItem(CODE, code);
            } catch {
              // private mode: typed again next time
            }
          }
          hear(m as FromTv);
        },
        () => {},
      );
    })
    // Also when the connection comes back, as after the phone was locked.
    .subscribe((status) => {
      if (mine !== turn) return;
      joined = status === 'SUBSCRIBED';
      void tell({ t: 'hello' });
    });
  const begun = Date.now();
  let ticks = 0;
  clock = setInterval(() => {
    const time = Date.now();
    // The television speaks for as long as it hears someone.
    if (++ticks % 5 === 0 && isConnected(view)) void tell({ t: 'hello' });
    if (view.phase === 'connecting') {
      if (time - begun > ANSWER_MS) show({ phase: 'notFound' });
      else void tell({ t: 'hello' });
    } else if (view.phase !== 'notFound' && time - heardAt > QUIET_MS) {
      if (!view.quiet) show({ quiet: true });
    } else if (view.phase === 'opening' && startBy && time > startBy) {
      void loadNext();
    }
  }, 2000);
}

/** The app is on the television itself: one connection, for as long as it is open. */
export function connectHere(obey: (message: ToTv) => void): (said: FromTv) => void {
  here = obey;
  show({ phase: 'ready' });
  clock ??= setInterval(() => {
    if (view.phase === 'opening' && startBy && Date.now() > startBy) void loadNext();
  }, 2000);
  return (said) => void setTimeout(hear, 0, said);
}

/** Leaves the television, which goes back to its code. */
export function disconnectTv(): void {
  if (view.phase === 'off') return;
  const old = channel;
  leaving = tell({ t: 'bye' })
    .catch(() => {})
    .then(() => old && supabase.removeChannel(old));
  clearInterval(clock);
  turn++;
  channel = null;
  joined = false;
  film = null;
  now = null;
  cues = [];
  left = [];
  page = opening = null;
  show(OFF);
  void awake?.release();
  awake = null;
}

export function openOnTv(next: TvFilm): void {
  film = next;
  left = [...next.sources];
  show({ time: next.at, duration: 0, paused: false, ended: false, href: null, waits: 0 });
  void loadNext();
}

let fit: 'fit' | 'fill' | 'stretch' = 'fit';
export function fitOnTv(next: typeof fit): void {
  fit = next;
  if (film) void tell({ t: 'fit', fit });
}

export function cuesOnTv(next: [number, number, string][], how: CueLook): void {
  cues = next;
  look = how;
  if (film) void tell({ t: 'cues', cues, look });
}

/** The film is over with: the television goes back to the page it had. */
export function stopOnTv(): void {
  if (!film) return;
  film = null;
  now = null;
  cues = [];
  left = [];
  loadId++;
  startBy = 0;
  void tell({ t: 'stop' });
  show({ phase: 'ready', time: 0, duration: 0, paused: false, ended: false, href: null });
}

export function showPage(next: TvPage): void {
  page = next;
  void tell({ t: 'page', page });
}

/** What was asked for, shown until it plays; null once it is over with. */
export function openingOnTv(next: TvOpening | null): void {
  opening = next;
  void tell({ t: 'opening', film: next });
}

export const panelOnTv = (panel: TvPage | null) => void tell({ t: 'panel', page: panel });
/** After the film is over with: that takes what is on the screen away. */
export const sayOnTv = (text: string) => void setTimeout(() => void tell({ t: 'say', text }), 400);

export const pressOnTv = (key: TvKey) => void tell({ t: 'key', key });

const choices = new Set<(act: string) => void>();
/** What is chosen on the television, with its own remote or this one. */
export function onTvChoice(cb: (act: string) => void): () => void {
  choices.add(cb);
  return () => choices.delete(cb);
}

/** A locked phone stops: it could not send the next episode, nor open what is chosen there. */
let awake: WakeLockSentinel | null = null;
async function stayAwake(): Promise<void> {
  if (here || document.visibilityState !== 'visible' || !isConnected(view)) return;
  const lock = await navigator.wakeLock?.request('screen').catch(() => null);
  if (!lock) return;
  if (isConnected(view) && (!awake || awake.released)) awake = lock;
  else void lock.release();
}
document.addEventListener('visibilitychange', () => void stayAwake());

export const isConnected = (v: TvView) =>
  v.phase !== 'off' && v.phase !== 'connecting' && v.phase !== 'notFound';

export const tvControls = {
  /** It plays badly, or without sound, which the television doesn't say: another source. */
  another() {
    void loadNext();
  },
  toggle() {
    void tell({ t: view.paused ? 'play' : 'pause' });
    show({ paused: !view.paused });
  },
  seek(to: number) {
    const at = Math.max(0, view.duration ? Math.min(view.duration - 1, to) : to);
    void tell({ t: 'seek', to: at });
    show({ time: at });
  },
};

export const tvNow = (): TvView => view;
export function useTv(): TvView {
  return useSyncExternalStore((cb) => {
    listeners.add(cb);
    return () => listeners.delete(cb);
  }, tvNow);
}
