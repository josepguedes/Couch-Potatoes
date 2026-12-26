/**
 * Listens to a film that plays somewhere else (on a television): the stretch where the viewer is
 * is read from the link a second time, only for its voices and its own subtitle track, which the
 * subtitle sync measures against. While the film plays in the page, engine.ts does this instead.
 */
import { mark } from '../diagnostics';
import { clusterTicks, isCluster, timeSec } from './ebml';
import { lastCluster, withHeader } from './engine';
import { listen } from './ffmpeg';
import { parseMoov, sampleAt, soundFile, type Mp4Track } from './mp4Audio';
import { readRange, type Source } from './reader';
import { Session, type PlainVideo } from './session';
import type { MediaInfo } from '@/features/addons/streamingServer';
import type { MkvHead } from './ebml';

/** The film itself needs the line too: a stretch and no more. */
const STRETCH_SEC = 255;
const PIECE_SEC = 15;
const MB = 1024 * 1024;
const MIN_PIECE = 2 * MB;
const MAX_PIECE = 16 * MB;
const OVERSCAN = MB / 4;
/** The most read in search of where the next cluster begins. */
const MAX_STRETCH = 48 * MB;

type Reader = {
  session: Session;
  audio: number;
  from: number;
  /** Listened up to this film time. */
  reached: number;
  until: number;
  users: number;
  /** Nothing more to read, or it failed. */
  done: boolean;
};
let reader: Reader | null = null;

/** Joins two pieces that follow each other. */
function join(a: Uint8Array, b: Uint8Array): Uint8Array {
  const both = new Uint8Array(a.length + b.length);
  both.set(a);
  both.set(b, a.length);
  return both;
}

/** The largest index of a film taken into memory. */
const MAX_MOOV = 64 * MB;

/** An MP4 file as the sync sees it: its length, its sound tracks, and what was listened to. */
class Mp4Session extends Session {
  constructor(
    src: Source,
    private readonly seconds: number,
    readonly tracks: (Mp4Track | null)[],
  ) {
    const none = new Uint8Array(0);
    super(src.link, src.url, src.total, {} as MkvHead, none, {} as MediaInfo, [], null);
  }
  override get duration(): number {
    return this.seconds;
  }
}

/** Finds the index of an MP4 file, at its start or at its end, and reads it. */
async function openMp4(link: string, plain: PlainVideo): Promise<Mp4Session> {
  const src: Source = { link, url: plain.url, total: plain.total };
  const read = (from: number, size: number) =>
    readRange(src, from, Math.min(src.total, from + size) - 1, { patienceMs: 20_000 });
  for (let at = 0, boxes = 0; at + 16 <= src.total && boxes < 32; boxes++) {
    const head = await read(at, 16);
    const dv = new DataView(head.buffer, head.byteOffset, head.byteLength);
    let size = dv.getUint32(0);
    if (size === 1) size = Number(dv.getBigUint64(8));
    else if (size === 0) size = src.total - at;
    if (String.fromCharCode(...head.subarray(4, 8)) === 'moov') {
      if (size > MAX_MOOV) break;
      const { duration, audio } = parseMoov(await read(at, size));
      return new Mp4Session(src, duration, audio);
    }
    if (size < 8) break;
    at += size;
  }
  throw new Error('no index found in the MP4');
}

const mp4s = new Map<string, Promise<Mp4Session>>();

export function mp4Session(link: string, plain: PlainVideo): Promise<Session> {
  let p = mp4s.get(link);
  if (!p) {
    p = openMp4(link, plain);
    mp4s.set(link, p);
    p.catch(() => mp4s.delete(link));
  }
  return p;
}

async function runMp4(r: Reader, session: Mp4Session, alive: () => boolean): Promise<void> {
  const track = session.tracks[r.audio] ?? session.tracks[0];
  if (!track) throw new Error('a kind of sound that cannot be read');
  let from = sampleAt(track, r.from);
  const count = track.time.length;
  while (alive() && r.reached < r.until && from < count) {
    const to = Math.max(from + 1, sampleAt(track, track.time[from]! + PIECE_SEC));
    const end = Math.min(count, to);
    // The sound is spread among the picture: the stretch that holds it all is read.
    let lo = Infinity;
    let hi = 0;
    for (let i = from; i < end; i++) {
      lo = Math.min(lo, track.pos[i]!);
      hi = Math.max(hi, track.pos[i]! + track.size[i]!);
    }
    if (hi - lo > MAX_STRETCH) throw new Error('sound too far apart in the file');
    const bytes = await readRange(session, lo, hi - 1, { alive });
    const file = soundFile(track, from, end, bytes, lo);
    const { pcm } = await listen(file, 0, null, track.ext);
    const start = track.time[from]!;
    const until = end < count ? track.time[end]! : session.duration;
    session.addAudio(start, pcm);
    session.addCoverage(start, until);
    r.reached = Math.max(r.reached, until);
    from = end;
  }
}

async function run(r: Reader): Promise<void> {
  const { session } = r;
  const alive = () => reader === r && r.users > 0;
  if (session instanceof Mp4Session) return runMp4(r, session, alive);
  const read = (from: number, size: number) =>
    readRange(session, from, Math.min(session.total, from + size) - 1, { alive });
  const perSec = session.total / Math.max(1, session.duration);
  const size = Math.min(MAX_PIECE, Math.max(MIN_PIECE, perSec * PIECE_SEC));
  let { pos } = session.clusterFor(r.from);
  while (alive() && r.reached < r.until && pos < session.total) {
    let data = await read(pos, Math.round(size) + OVERSCAN);
    // Whole clusters only; a heavy film can have one larger than the piece.
    let cut = lastCluster(data);
    while (cut < 0 && pos + data.length < session.total) {
      if (!alive()) return;
      // Never the whole film for this.
      if (data.length > MAX_STRETCH) throw new Error('no cluster found');
      data = join(data, await read(pos + data.length, MIN_PIECE));
      cut = lastCluster(data);
    }
    const last = cut < 0 || pos + data.length >= session.total;
    const end = last ? session.duration : timeSec(session.head, clusterTicks(data, cut));
    const piece = data.subarray(0, last ? data.length : cut);
    pos += piece.length;
    if (piece.length < 16 || !isCluster(piece, 0)) continue;
    const from = timeSec(session.head, clusterTicks(piece, 0));
    session.addPlace(from, pos - piece.length);
    const { pcm, vtt } = await listen(withHeader(session, piece), r.audio, session.refStream);
    session.addRef(vtt);
    session.addAudio(from, pcm);
    session.addCoverage(from, end);
    r.reached = Math.max(r.reached, end);
  }
}

/**
 * Listens from film time `at` on. Askers about the same place share one reading. Returns how to
 * stop, and whether there is nothing more to come.
 */
export function hearFrom(session: Session, audio: number, at: number) {
  let r = reader;
  const same =
    r && !r.done && r.users > 0 && r.session === session && r.audio === audio
      ? at >= r.from - 1 && at <= r.reached + PIECE_SEC
      : false;
  if (!r || !same) {
    // What was already listened to isn't read again.
    const known = session.coverageAt(at);
    const from = known ? known[1] : at;
    const made: Reader = {
      session,
      audio,
      from: Math.max(0, from - 1),
      reached: from,
      until: at + STRETCH_SEC,
      users: 0,
      done: false,
    };
    r = reader = made;
    // After `users` is counted below.
    void Promise.resolve()
      .then(() => run(made))
      .catch((err: unknown) =>
        mark(`device: could not listen to the film: ${String(err).slice(0, 140)}`),
      )
      .finally(() => (made.done = true));
  }
  const mine = r;
  mine.users++;
  let left = false;
  return {
    stop: () => {
      if (!left) mine.users--;
      left = true;
    },
    done: () => mine.done,
  };
}
