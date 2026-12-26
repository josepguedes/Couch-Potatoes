/**
 * The little of Matroska (MKV) the phone needs to play a file piece by piece: where the
 * clusters (pieces of video) start, what time they begin at, the file's duration and its
 * index of seek points. Nothing is decoded here.
 */

const CLUSTER = 0x1f43b675;
const ID = {
  seekHead: 0x114d9b74,
  info: 0x1549a966,
  cues: 0x1c53bb6b,
  seek: 0x4dbb,
  seekId: 0x53ab,
  seekPosition: 0x53ac,
  timecodeScale: 0x2ad7b1,
  duration: 0x4489,
  cuePoint: 0xbb,
  cueTime: 0xb3,
  cueTrackPositions: 0xb7,
  cueClusterPosition: 0xf1,
  timecode: 0xe7,
} as const;

type Vint = { len: number; val: number; unknown: boolean };

/** An EBML variable-length number: `keepMarker` for element ids, off for sizes. */
function vint(b: Uint8Array, p: number, keepMarker: boolean): Vint | null {
  const first = b[p];
  if (first === undefined) return null;
  let len = 1;
  let mask = 0x80;
  while (len <= 8 && !(first & mask)) {
    mask >>= 1;
    len++;
  }
  if (len > 8 || p + len > b.length) return null;
  let val = keepMarker ? first : first & (mask - 1);
  let allOnes = (first & (mask - 1)) === mask - 1;
  for (let i = 1; i < len; i++) {
    const byte = b[p + i]!;
    val = val * 256 + byte;
    if (byte !== 255) allOnes = false;
  }
  return { len, val, unknown: !keepMarker && allOnes };
}

function uintOf(b: Uint8Array, p: number, n: number): number {
  let v = 0;
  for (let i = 0; i < n; i++) v = v * 256 + (b[p + i] ?? 0);
  return v;
}

function floatOf(b: Uint8Array, p: number, n: number): number {
  const dv = new DataView(b.buffer, b.byteOffset + p, n);
  return n === 4 ? dv.getFloat32(0) : dv.getFloat64(0);
}

type Element = { id: number; ds: number; size: number };

function* children(b: Uint8Array, start: number, end: number): Generator<Element> {
  let p = start;
  while (p < end) {
    const id = vint(b, p, true);
    if (!id) return;
    const sz = vint(b, p + id.len, false);
    if (!sz) return;
    const ds = p + id.len + sz.len;
    const size = sz.unknown ? end - ds : sz.val;
    yield { id: id.val, ds, size };
    p = ds + size;
  }
}

/** A point of the file's index: the piece that starts at (or just before) this time. */
export type CuePoint = { time: number; pos: number };

export type MkvHead = {
  /** Where the segment's data starts (the positions in the index count from here). */
  segStart: number;
  /** Nanoseconds per timecode tick (1 000 000 → milliseconds). */
  scale: number;
  /** Duration in timecode ticks. */
  duration: number;
  /** Where the index lives, when it is not before the first piece. */
  cuePos: number | null;
  cues: CuePoint[] | null;
  /** Offset of the first cluster, or -1 when more of the file is needed. */
  firstCluster: number;
};

export const durationSec = (h: MkvHead) => (h.duration * h.scale) / 1e9;
export const timeSec = (h: MkvHead, ticks: number) => (ticks * h.scale) / 1e9;

export function parseCues(b: Uint8Array, ds: number, end: number): CuePoint[] {
  const out: { t: number; pos: number }[] = [];
  for (const cp of children(b, ds, end)) {
    if (cp.id !== ID.cuePoint) continue;
    let t = 0;
    let pos: number | null = null;
    for (const c of children(b, cp.ds, cp.ds + cp.size)) {
      if (c.id === ID.cueTime) t = uintOf(b, c.ds, c.size);
      if (c.id === ID.cueTrackPositions)
        for (const q of children(b, c.ds, c.ds + c.size))
          if (q.id === ID.cueClusterPosition && pos === null) pos = uintOf(b, q.ds, q.size);
    }
    if (pos !== null) out.push({ t, pos });
  }
  return out.map((c) => ({ time: c.t, pos: c.pos }));
}

/** Reads the start of a Matroska file (everything before the first cluster). */
export function parseHead(b: Uint8Array): MkvHead {
  const head: MkvHead = {
    segStart: 0,
    scale: 1_000_000,
    duration: 0,
    cuePos: null,
    cues: null,
    firstCluster: -1,
  };
  let p = 0;
  const eh = vint(b, p, true);
  const es = eh && vint(b, p + eh.len, false);
  if (!eh || !es || eh.val !== 0x1a45dfa3) throw new Error('not a Matroska file');
  p += eh.len + es.len + es.val;
  const sg = vint(b, p, true);
  const ss = sg && vint(b, p + sg.len, false);
  if (!sg || !ss) throw new Error('not a Matroska file');
  head.segStart = p + sg.len + ss.len;
  p = head.segStart;
  while (p + 12 < b.length) {
    const id = vint(b, p, true);
    const sz = id && vint(b, p + id.len, false);
    if (!id || !sz) break;
    const ds = p + id.len + sz.len;
    if (id.val === CLUSTER) {
      head.firstCluster = p;
      break;
    }
    const end = Math.min(ds + sz.val, b.length);
    if (id.val === ID.seekHead) {
      for (const sk of children(b, ds, end)) {
        if (sk.id !== ID.seek) continue;
        let sid = 0;
        let spos = 0;
        for (const c of children(b, sk.ds, sk.ds + sk.size)) {
          if (c.id === ID.seekId) sid = uintOf(b, c.ds, c.size);
          if (c.id === ID.seekPosition) spos = uintOf(b, c.ds, c.size);
        }
        if (sid === ID.cues) head.cuePos = spos;
      }
    } else if (id.val === ID.info) {
      for (const c of children(b, ds, end)) {
        if (c.id === ID.timecodeScale) head.scale = uintOf(b, c.ds, c.size);
        if (c.id === ID.duration) head.duration = floatOf(b, c.ds, c.size);
      }
    } else if (id.val === ID.cues) {
      head.cues = parseCues(b, ds, end);
    }
    p = ds + sz.val;
  }
  return head;
}

/** The index read from its own place in the file (`bytes` starts at the cues element). */
export function parseCuesElement(bytes: Uint8Array): CuePoint[] {
  const e = vint(bytes, 0, true);
  const s = e && vint(bytes, e.len, false);
  if (!e || !s) return [];
  const ds = e.len + s.len;
  return parseCues(bytes, ds, Math.min(bytes.length, ds + s.val));
}

/** Where the timecode of the cluster at `i` is; files made by ffmpeg have a checksum before it. */
function timecodeOf(b: Uint8Array, i: number): number {
  const sz = vint(b, i + 4, false);
  if (!sz) return -1;
  let p = i + 4 + sz.len;
  if (b[p] === 0xbf && b[p + 1] === 0x84) p += 6;
  return b[p] === ID.timecode ? p : -1;
}

/** Is there a real cluster starting at `i`? (Its id, then a size, then its timecode.) */
export function isCluster(b: Uint8Array, i: number): boolean {
  if (b[i] !== 0x1f || b[i + 1] !== 0x43 || b[i + 2] !== 0xb6 || b[i + 3] !== 0x75) return false;
  return timecodeOf(b, i) > 0;
}

/** The time (in timecode ticks) a cluster starts at. */
export function clusterTicks(b: Uint8Array, i: number): number {
  const p = timecodeOf(b, i);
  const n = vint(b, p + 1, false)!;
  return uintOf(b, p + 1 + n.len, n.val);
}
