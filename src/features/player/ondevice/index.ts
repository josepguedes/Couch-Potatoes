/**
 * The phone as its own streaming server: the same questions the app asks the streaming server
 * (what is in this file, what is its hash, where are the subtitles in time) answered here, by
 * reading the file from its link. See engine.ts for the playing.
 */
import type { AudioSync, FileHash, MediaInfo } from '@/features/addons/streamingServer';
import { REF_MIN_SEC, refAnswer } from '../../../../streaming-server/src/refsync';
import { mark, seconds } from '../diagnostics';
import { getSession, openSubtitlesHash } from './session';

export { attachDevice, deviceSupported } from './engine';
export type { DeviceHooks } from './engine';

/** Stands where a streaming server's address would be: "play it on this device". */
export const DEVICE_SERVER = 'device:';
export const isDeviceServer = (server: string) => server === DEVICE_SERVER;

export const deviceSrc = (url: string, audio: number) => `device:${audio}:${url}`;
export function parseDeviceSrc(src: string): { url: string; audio: number } | null {
  const m = /^device:(\d+):([^]*)$/.exec(src);
  return m ? { audio: Number(m[1]), url: m[2]! } : null;
}

export async function deviceProbe(url: string, signal?: AbortSignal): Promise<MediaInfo | null> {
  const started = Date.now();
  mark('device: reading the start of the file');
  try {
    const { media } = await getSession(url, signal);
    mark(
      `device: file read after ${seconds(started)}: ${media.video?.codec}/${media.audio[0]?.codec}`,
    );
    // Embedded tracks are read for the sync only (their lines are not shown as a choice yet).
    return { ...media, subtitles: [] };
  } catch (err) {
    mark(`device: could not read the file after ${seconds(started)}: ${String(err).slice(0, 140)}`);
    return null;
  }
}

export async function deviceHash(url: string, signal?: AbortSignal): Promise<FileHash | null> {
  return openSubtitlesHash(url, signal).catch(() => null);
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const id = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(id);
        reject(signal.reason);
      },
      { once: true },
    );
  });

type Lines = { start: number; end: number }[];
const pairs = (list: Lines): [number, number][] => list.map((c) => [c.start, c.end]);
/** Give up after this much video has been read without the lines settling anywhere. */
const GIVE_UP_SEC = 180;
const WAIT_MS = 150_000;

/**
 * The delay of the subtitle lines, measured against the subtitle track inside the file as it is
 * read (the stretch the viewer is in). Waits for enough of it to have been read; null when the
 * file has no such track or the lines fit nowhere. `alternatives`: other files in the language,
 * tried when these fit nowhere.
 */
export async function deviceSync(
  url: string,
  cues: Lines,
  at: number | undefined,
  alternatives: Lines[],
  signal?: AbortSignal,
): Promise<AudioSync | null> {
  const session = await getSession(url, signal);
  if (session.refStream === null) return null;
  const until = Date.now() + WAIT_MS;
  while (Date.now() < until) {
    const run = at === undefined ? session.lastCoverage : session.coverageAt(at);
    if (run && run[1] - run[0] >= REF_MIN_SEC + 5) {
      const from = Math.max(run[0], run[1] - 600);
      const lists = [cues, ...alternatives];
      for (const [i, list] of lists.entries()) {
        const ans = refAnswer(pairs(list), session.refCues, from, run[1]);
        if (ans)
          return {
            scale: 1,
            offset: ans.offset,
            confidence: 1,
            windows: ans.lines.length,
            ...(ans.parts ? { parts: ans.parts } : {}),
            lines: ans.lines,
            ...(i > 0 ? { alternative: i - 1 } : {}),
          };
      }
      if (run[1] - run[0] >= GIVE_UP_SEC) return null;
    }
    await sleep(700, signal);
  }
  return null;
}
