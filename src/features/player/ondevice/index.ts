/**
 * The phone as its own streaming server: the same questions the app asks the streaming server
 * (what is in this file, what is its hash, where are the subtitles in time) answered here, by
 * reading the file from its link. See engine.ts for the playing.
 */
import type { AudioSync, FileHash, MediaInfo } from '@/features/addons/streamingServer';
import { REF_MIN_SEC, refAnswer } from '../../../../streaming-server/src/refsync';
import { mark, seconds } from '../diagnostics';
import { FULL_FIT_SEC } from './audioFit';
import { fitInBackground } from './fitter';
import { hearFrom, mp4Session } from './hear';
import { getSession, openSubtitlesHash, PlainVideo, type Session } from './session';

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

export async function deviceProbe(url: string): Promise<MediaInfo | null> {
  const started = Date.now();
  mark('device: reading the start of the file');
  try {
    const { media } = await getSession(url);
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
/** The most listened to for one answer; when that can't tell, more would not either. */
const LISTEN_SEC = 240;
/** Asked again each time this much more has been read. */
const STEP_SEC = 15;
const WAIT_MS = 150_000;
/** With this many lines of its own in the stretch, the file's track decides by itself. */
const OWN_LINES = 10;

/** Askers about the same stretch (the automatic sync, the button) share one measurement. */
const measured = new Map<string, Promise<AudioSync | null>>();

function fitStretch(
  session: Session,
  from: number,
  to: number,
  cues: Lines,
  alternatives: Lines[],
  prior: number | undefined,
  wide: boolean,
): Promise<AudioSync | null> {
  const key = [
    session.link,
    from.toFixed(1),
    to.toFixed(1),
    cues.length,
    cues[0]?.start,
    cues.at(-1)?.start,
    alternatives.length,
    prior ?? '',
    wide,
  ].join('|');
  const known = measured.get(key);
  if (known) return known;
  const pcm = session.audioBetween(from, to);
  if (!pcm) return Promise.resolve(null);
  const answer = fitInBackground({
    pcm,
    start: from,
    duration: session.duration,
    cues: pairs(cues),
    alternatives: alternatives.map(pairs),
    prior,
    wide,
  });
  measured.set(key, answer);
  if (measured.size > 20) measured.delete(measured.keys().next().value!);
  return answer;
}

function fitOwnTrack(session: Session, run: [number, number], lists: Lines[]): AudioSync | null {
  const from = Math.max(run[0], run[1] - 600);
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
  return null;
}

/**
 * The delay of the subtitle lines where the viewer is, measured as the video is read: against
 * the subtitle track inside the file when it has one (exact), else against the voices.
 * `alternatives`: other files in the language, tried when these lines fit nowhere.
 */
export async function deviceSync(
  url: string,
  cues: Lines,
  at: number | undefined,
  alternatives: Lines[],
  signal?: AbortSignal,
  prior?: number,
  wide = false,
  /** The film plays elsewhere: what is listened to is read for this, from this audio track. */
  readAudio?: number,
): Promise<AudioSync | null> {
  const session = await getSession(url).catch((err: unknown) => {
    // An MP4 the television plays by itself: read for this alone.
    if (err instanceof PlainVideo && readAudio !== undefined) return mp4Session(url, err);
    throw err;
  });
  if (signal?.aborted) throw signal.reason;
  const reading =
    readAudio === undefined || at === undefined ? null : hearFrom(session, readAudio, at);
  try {
    return await measure(session, cues, at, alternatives, signal, prior, wide, reading?.done);
  } finally {
    reading?.stop();
  }
}

async function measure(
  session: Session,
  cues: Lines,
  at: number | undefined,
  alternatives: Lines[],
  signal: AbortSignal | undefined,
  prior: number | undefined,
  wide: boolean,
  /** Nothing more is going to be read. */
  over?: () => boolean,
): Promise<AudioSync | null> {
  const started = Date.now();
  let tried = 0;
  let triedAt = started;
  while (Date.now() - started < WAIT_MS) {
    // Asked before looking: what came last is still measured.
    const last = over?.() ?? false;
    const run = at === undefined ? session.lastCoverage : session.coverageAt(at);
    const length = run ? run[1] - run[0] : 0;
    const whole = run !== null && run[0] < 1 && run[1] > session.duration - 5;
    if (run && length >= REF_MIN_SEC + 5 && (length >= tried + STEP_SEC || (whole && !tried))) {
      tried = length;
      triedAt = Date.now();
      const own = fitOwnTrack(session, run, [cues, ...alternatives]);
      if (own) {
        mark(`device: subtitles timed by the file's own track, ${own.offset.toFixed(2)} s`);
        return own;
      }
      const has = session.refCues.filter(([s]) => s >= run[0] && s < run[1]).length;
      if (has < OWN_LINES || length >= FULL_FIT_SEC) {
        const near = Math.min((at ?? run[1]) - STEP_SEC, run[1] - LISTEN_SEC);
        const from = Math.max(run[0], Math.floor(near / STEP_SEC) * STEP_SEC);
        const to = Math.min(run[1], from + LISTEN_SEC);
        const heard = await fitStretch(session, from, to, cues, alternatives, prior, wide);
        if (signal?.aborted) throw signal.reason;
        if (heard) {
          mark(
            `device: subtitles timed by the voices, ${heard.offset.toFixed(2)} s, from ${Math.round(to - from)} s of audio after ${seconds(started)}`,
          );
          return heard;
        }
        if (whole || to - from >= LISTEN_SEC - 2 * STEP_SEC) break;
      }
    }
    // Enough was heard, and nothing more is being read (the video is paused).
    if (last || (tried >= FULL_FIT_SEC && Date.now() - triedAt > 15_000)) break;
    await sleep(500, signal);
  }
  mark(`device: no timing found from ${Math.round(tried)} s read, after ${seconds(started)}`);
  return null;
}
