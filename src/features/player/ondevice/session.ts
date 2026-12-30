/**
 * What the phone knows about one video file it plays itself: its size, the start of the file
 * (tracks, index), the audio and subtitle tracks, and — as the video is read piece by piece —
 * the lines of the file's own subtitle track, which the subtitle sync measures against.
 */
import type { MediaInfo } from '@/features/addons/streamingServer';
import { refCuesOf, type Cue } from '../../../../streaming-server/src/refsync';
import { mark, seconds } from '../diagnostics';
import { durationSec, parseCuesElement, parseHead, type CuePoint, type MkvHead } from './ebml';
import { PCM_BYTES_PER_SEC } from './audioFit';
import { loadFFmpeg, parseProbe, probeBytes } from './ffmpeg';
import { openLink } from './link';
import { readRange, type Source } from './reader';

const HEAD_BYTES = 2 * 1024 * 1024;
/** Audio kept for the sync: the last minutes read. */
const KEEP_AUDIO_SEC = 480;

/** The file's own text subtitle track to measure against: English if it has it. */
function pickRefStream(media: MediaInfo): number | null {
  const usable = (media.subtitles ?? []).filter(
    (s) => !s.forced && /^(subrip|ass|ssa|webvtt|mov_text|text)$/.test(s.codec),
  );
  return (usable.find((s) => s.lang === 'eng') ?? usable[0])?.index ?? null;
}

export class Session {
  readonly refVtts: string[] = [];
  refCues: Cue[] = [];
  private audio: { start: number; pcm: Uint8Array }[] = [];
  /** Stretches of the film read so far: [from, to] in film seconds. */
  private runs: [number, number][] = [];
  /** The stretch most recently read (where the viewer is, or just was). */
  lastCoverage: [number, number] | null = null;

  /** Where clusters begin, as they are read: [film time, place in the file]. */
  private seen: { time: number; pos: number }[] = [];

  constructor(
    readonly link: string,
    /** Where the file is read from (the link's redirects already followed); it may be renewed. */
    public url: string,
    readonly total: number,
    readonly head: MkvHead,
    readonly headBytes: Uint8Array,
    readonly media: MediaInfo,
    readonly cues: CuePoint[],
    /** The first video of the file, which came with its header: used once, then let go. */
    public opening: Uint8Array | null,
  ) {}

  get hevc(): boolean {
    return this.media.video?.codec === 'hevc';
  }
  get refStream(): number | null {
    return pickRefStream(this.media);
  }

  addRef(vtt: string): void {
    if (!vtt) return;
    this.refVtts.push(vtt);
    this.refCues = refCuesOf(this.refVtts);
  }

  /** Voices from film time `start` on. */
  addAudio(start: number, pcm: Uint8Array): void {
    if (!pcm.length) return;
    this.audio.push({ start, pcm });
    let kept = this.audio.reduce((n, a) => n + a.pcm.length, 0);
    while (kept > KEEP_AUDIO_SEC * PCM_BYTES_PER_SEC && this.audio.length > 1)
      kept -= this.audio.shift()!.pcm.length;
  }

  /** The voices from film time `from` to `to`; null when a good part of them is missing. */
  audioBetween(from: number, to: number): Uint8Array | null {
    const at = (sec: number) => Math.round((sec - from) * (PCM_BYTES_PER_SEC / 2)) * 2;
    const out = new Uint8Array(Math.max(0, at(to)));
    let filled = 0;
    for (const { start, pcm } of this.audio) {
      const pos = at(start);
      const a = Math.max(0, pos);
      const b = Math.min(out.length, pos + (pcm.length & ~1));
      if (b <= a) continue;
      out.set(pcm.subarray(a - pos, b - pos), a);
      filled += b - a;
    }
    return filled >= out.length * 0.95 ? out : null;
  }

  addCoverage(from: number, to: number): void {
    if (to <= from) return;
    const merged: [number, number][] = [];
    let cur: [number, number] = [from, to];
    for (const r of [...this.runs].sort((a, b) => a[0] - b[0])) {
      if (r[1] < cur[0] - 1 || r[0] > cur[1] + 1) merged.push(r);
      else cur = [Math.min(cur[0], r[0]), Math.max(cur[1], r[1])];
    }
    merged.push(cur);
    this.runs = merged.sort((a, b) => a[0] - b[0]);
    this.lastCoverage = cur;
  }

  /** The stretch read so far that holds (or follows) the film time `at`, if any. */
  coverageAt(at: number): [number, number] | null {
    return this.runs.find((r) => at >= r[0] - 1 && at <= r[1] + 1) ?? null;
  }

  addPlace(time: number, pos: number): void {
    if (!this.seen.some((s) => s.pos === pos)) this.seen.push({ time, pos });
  }

  /** The piece of the file to start from to play at film time `t` (index of the file). */
  clusterFor(t: number): { pos: number; time: number } {
    let best: CuePoint | null = null;
    for (const c of this.cues) {
      if ((c.time * this.head.scale) / 1e9 <= t) best = c;
      else break;
    }
    let at = best
      ? { pos: this.head.segStart + best.pos, time: (best.time * this.head.scale) / 1e9 }
      : { pos: this.head.firstCluster, time: 0 };
    // Files with a poor index, or none: what was already read says it better.
    for (const s of this.seen) if (s.time <= t && s.time > at.time) at = s;
    return at;
  }

  get duration(): number {
    return durationSec(this.head);
  }
}

const sessions = new Map<string, Promise<Session>>();

/** Opens the file (once per link): the first bytes, the index, and what ffmpeg finds in it. */
export function getSession(url: string): Promise<Session> {
  let p = sessions.get(url);
  if (!p) {
    p = open(url);
    sessions.set(url, p);
    p.catch(() => sessions.delete(url));
  }
  return p;
}

/** The address stopped working (they expire): the next try starts from the link again. */
export function forgetSession(url: string): void {
  sessions.delete(url);
}

/** Not an MKV, but a file the browser opens by itself. */
export class PlainVideo extends Error {
  constructor(
    readonly url: string,
    readonly total = 0,
  ) {
    super('plays as it is');
  }
}
const isMp4 = (b: Uint8Array) => String.fromCharCode(...b.subarray(4, 8)) === 'ftyp';

/**
 * No film or episode is this small. When a debrid service doesn't have the file yet ("isn't ready
 * at your debrid server"), the addon answers with a short video that says so (about 5 MB), which
 * would otherwise be played as the film for as long as it takes to give up on it.
 */
const SMALLEST_FILM = 30 * 1024 * 1024;

async function open(link: string): Promise<Session> {
  const t0 = Date.now();
  void loadFFmpeg().catch(() => {}); // alongside the reading, which takes as long
  const { target: url, total } = await openLink(link);
  mark(`device: ${Math.round(total / 1e6)} MB file found after ${seconds(t0)}`);
  if (total < SMALLEST_FILM) {
    mark(
      'device: too small to be the film: the debrid service does not have it ready, next source',
    );
    throw new Error('not ready at the debrid service');
  }
  const src: Source = { link, url, total };
  // Not started yet: with another source to try, don't insist for long.
  const read = (from: number, to: number) => readRange(src, from, to, { patienceMs: 20_000 });
  let bytes = await read(0, Math.min(total, HEAD_BYTES) - 1);
  if (isMp4(bytes)) throw new PlainVideo(src.url, total);
  let head = parseHead(bytes);
  if (head.firstCluster < 0) {
    bytes = await read(0, Math.min(total, 10 * HEAD_BYTES) - 1);
    head = parseHead(bytes);
  }
  if (head.firstCluster < 0) throw new Error('no video found');
  mark(`device: header downloaded after ${seconds(t0)}, starting ffmpeg`);
  const at = head.cuePos === null ? null : head.segStart + head.cuePos;
  const [log, cues] = await Promise.all([
    probeBytes(bytes),
    head.cues ??
      (at === null || at >= total
        ? []
        : read(at, Math.min(total, at + 2 * 1024 * 1024) - 1).then(parseCuesElement)),
  ]);
  return new Session(
    link,
    src.url,
    total,
    head,
    bytes.slice(0, head.firstCluster),
    parseProbe(log, durationSec(head)),
    cues,
    bytes.slice(head.firstCluster),
  );
}

/** OpenSubtitles hash of the file (its size plus the first and last 64 KiB). */
export async function openSubtitlesHash(
  url: string,
  signal?: AbortSignal,
): Promise<{ hash: string; size: number } | null> {
  const s = await getSession(url);
  const opts = { alive: () => !signal?.aborted, patienceMs: 20_000 };
  const first = await readRange(s, 0, 65535, opts);
  const last = await readRange(s, Math.max(0, s.total - 65536), s.total - 1, opts);
  let h = BigInt(s.total);
  for (const u of [first, last]) {
    const dv = new DataView(u.buffer, u.byteOffset, u.byteLength - (u.byteLength % 8));
    for (let i = 0; i < dv.byteLength; i += 8)
      h = (h + dv.getBigUint64(i, true)) & 0xffffffffffffffffn;
  }
  return { hash: h.toString(16).padStart(16, '0'), size: s.total };
}
