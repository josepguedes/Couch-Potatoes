/**
 * Small localStorage cache with expiry, so pressing Play is instant the second time:
 * stream lists, the stream that worked, streams that failed and the measured speed.
 */
import type { Candidate, Fingerprint } from './ranking';

type Entry<T> = { v: T; exp: number };
const PREFIX = 'cp.player.';
const MAX_STREAM_ENTRIES = 40;

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const e = JSON.parse(raw) as Entry<T>;
    if (e.exp < Date.now()) {
      localStorage.removeItem(PREFIX + key);
      return null;
    }
    return e.v;
  } catch {
    return null;
  }
}

function write<T>(key: string, v: T, ttlMs: number): void {
  try {
    localStorage.setItem(
      PREFIX + key,
      JSON.stringify({ v, exp: Date.now() + ttlMs } satisfies Entry<T>),
    );
  } catch {
    // Storage full or blocked: drop old stream lists and carry on.
    pruneStreams(0);
  }
}

const HOUR = 3600_000;
const DAY = 24 * HOUR;

// ─── Stream lists per video ───────────────────────────────────────────────────

export function getCachedStreams(videoKey: string): { streams: Candidate[]; at: number } | null {
  return read(`streams.${videoKey}`);
}

export function setCachedStreams(videoKey: string, streams: Candidate[]): void {
  write(`streams.${videoKey}`, { streams, at: Date.now() }, 3 * HOUR);
  pruneStreams(MAX_STREAM_ENTRIES);
}

function pruneStreams(keep: number): void {
  try {
    const keys = Object.keys(localStorage).filter((k) => k.startsWith(`${PREFIX}streams.`));
    if (keys.length <= keep) return;
    const byAge = keys
      .map((k) => {
        try {
          return {
            k,
            exp: (JSON.parse(localStorage.getItem(k) ?? '{}') as Entry<unknown>).exp ?? 0,
          };
        } catch {
          return { k, exp: 0 };
        }
      })
      .sort((a, b) => a.exp - b.exp);
    for (const { k } of byAge.slice(0, keys.length - keep)) localStorage.removeItem(k);
  } catch {
    // ignore
  }
}

// ─── What worked / failed ─────────────────────────────────────────────────────

export type Preferred = { href: string; bingeGroup?: string; fp?: Fingerprint };

export const getPreferred = (titleKey: string) => read<Preferred>(`ok.${titleKey}`);
export const setPreferred = (titleKey: string, p: Preferred) =>
  write(`ok.${titleKey}`, p, 14 * DAY);

const FAILED = 'failed2';

export function getFailed(): Set<string> {
  return new Set(read<string[]>(FAILED) ?? []);
}

export function clearFailed(hrefs: Iterable<string>): void {
  const drop = new Set(hrefs);
  write(
    FAILED,
    [...getFailed()].filter((h) => !drop.has(h)),
    DAY,
  );
}

export function addFailed(href: string): void {
  const list = [...getFailed()].filter((h) => h !== href).slice(-200);
  write(FAILED, [...list, href], DAY);
}

// ─── The subtitle that worked ────────────────────────────────────────────────

/** The subtitle file that stayed on screen for this video and language (two weeks). */
export const getGoodSub = (key: string) => read<string>(`goodsub.${key}`);
export const setGoodSub = (key: string, url: string) => write(`goodsub.${key}`, url, 14 * DAY);

// ─── Timing measured on the audio ────────────────────────────────────────────

/**
 * Kept so the same file and subtitle are never listened to twice (a month). The number goes up
 * when the measuring changes: answers from the old way (which could be tens of seconds off on
 * dialogue over music) are not used again.
 */
export const getSync = <T>(key: string) => read<T>(`sync4.${key}`);
export const setSync = <T>(key: string, v: T) => write(`sync4.${key}`, v, 30 * DAY);

// ─── What the viewer reported ────────────────────────────────────────────────

/** Sources reported as wrong for a title: never offered again (a week). */
export const getBanned = (titleKey: string): Set<string> =>
  new Set(read<string[]>(`banned.${titleKey}`) ?? []);
export function addBanned(titleKey: string, href: string): void {
  const list = [...getBanned(titleKey)].filter((h) => h !== href).slice(-100);
  write(`banned.${titleKey}`, [...list, href], 7 * DAY);
}

/** Subtitle files reported as wrong for a title (two weeks). */
export const getBannedSubs = (titleKey: string): Set<string> =>
  new Set(read<string[]>(`bannedSubs.${titleKey}`) ?? []);
export function addBannedSub(titleKey: string, url: string): void {
  const list = [...getBannedSubs(titleKey)].filter((u) => u !== url).slice(-100);
  write(`bannedSubs.${titleKey}`, [...list, url], 14 * DAY);
}

// ─── Connection speed ─────────────────────────────────────────────────────────

/** Mbit/s, learnt from playback (stalls lower it, smooth sessions raise it). */
export const getMeasuredBandwidth = () => read<number>('bandwidth');
export const setMeasuredBandwidth = (mbps: number) =>
  write('bandwidth', Math.min(200, Math.max(1, mbps)), 7 * DAY);

/** Forget the sources remembered per title and the ones marked as failing. Returns how many. */
export function clearRemembered(): number {
  let n = 0;
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(`${PREFIX}ok.`) || key === `${PREFIX}${FAILED}`) {
        localStorage.removeItem(key);
        n++;
      }
    }
  } catch {
    // storage blocked: nothing to clear
  }
  return n;
}
