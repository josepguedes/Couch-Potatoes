/**
 * The voices of an MP4 file, for the subtitle sync of a film that plays on a television. ffmpeg
 * can't be handed a piece of an MP4, so the index of the file says where the sound of a stretch
 * is, and only that is put together into a file of sound alone.
 */
import { boxes, type Box } from './mp4';

export type Mp4Track = {
  /** What ffmpeg is told the file of sound is. */
  ext: 'aac' | 'ac3' | 'eac3' | 'mp3';
  /** For AAC: what goes in front of each piece of sound, without its length. */
  aac?: { profile: number; rate: number; channels: number };
  /** Per piece of sound: when it starts (seconds), where it is in the file, and how long. */
  time: Float64Array;
  pos: Float64Array;
  size: Uint32Array;
};

export type Mp4Index = { duration: number; audio: (Mp4Track | null)[] };

const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
/** The boxes inside `box`, `skip` bytes after its header. */
const inside = (b: Uint8Array, box: Box, skip = 0): Box[] => {
  const from = box.start + 8 + skip;
  return boxes(b.subarray(from, box.end)).map((x) => ({
    type: x.type,
    start: x.start + from,
    end: x.end + from,
  }));
};
const find = (list: Box[], type: string) => list.find((x) => x.type === type);

/** The AAC settings inside an `esds` box. */
function aacOf(b: Uint8Array, esds: Box): Mp4Track['aac'] | null {
  // The descriptor 5 holds them: its tag, a length (one to four bytes), then the settings.
  for (let i = esds.start + 12; i < esds.end - 4; i++) {
    if (b[i] !== 0x05) continue;
    let p = i + 1;
    while (p < i + 4 && b[p]! & 0x80) p++;
    const len = b[p]!;
    p++;
    if (len < 2 || len > 64) continue;
    const bits = (b[p]! << 8) | b[p + 1]!;
    const object = bits >> 11;
    const rate = (bits >> 7) & 15;
    const channels = (bits >> 3) & 15;
    if (rate > 12 || !channels) continue;
    // The extensions (HE-AAC) are found by the decoder in the sound itself.
    return { profile: object >= 1 && object <= 4 ? object - 1 : 1, rate, channels };
  }
  return null;
}

/** One sound track; null when it is of a kind that can't be taken apart this way. */
function trackOf(b: Uint8Array, mdia: Box): Mp4Track | null {
  const dv = view(b);
  const parts = inside(b, mdia);
  const mdhd = find(parts, 'mdhd');
  const minf = find(parts, 'minf');
  const stbl = minf && find(inside(b, minf), 'stbl');
  if (!mdhd || !stbl) return null;
  const scale = dv.getUint32(mdhd.start + (b[mdhd.start + 8] === 1 ? 28 : 20));
  const tables = inside(b, stbl);
  const get = (type: string) => find(tables, type);
  const stsd = get('stsd');
  const stts = get('stts');
  const stsc = get('stsc');
  const stsz = get('stsz');
  const stco = get('stco') ?? get('co64');
  if (!scale || !stsd || !stts || !stsc || !stsz || !stco) return null;

  const entry = inside(b, stsd, 8)[0];
  if (!entry) return null;
  const kinds: Record<string, Mp4Track['ext']> = {
    mp4a: 'aac',
    'ac-3': 'ac3',
    'ec-3': 'eac3',
    '.mp3': 'mp3',
  };
  const ext = kinds[entry.type];
  if (!ext) return null;
  let aac: Mp4Track['aac'];
  if (ext === 'aac') {
    // The fields of the entry take 28 bytes (more in the older QuickTime forms).
    const version = dv.getUint16(entry.start + 16);
    const skip = version === 1 ? 44 : version === 2 ? 64 : 28;
    const esds = find(inside(b, entry, skip), 'esds');
    const found = esds && aacOf(b, esds);
    if (!found) return null;
    aac = found;
  }

  const each = dv.getUint32(stsz.start + 12);
  const count = dv.getUint32(stsz.start + 16);
  const size = new Uint32Array(count);
  for (let i = 0; i < count; i++) size[i] = each || dv.getUint32(stsz.start + 20 + 4 * i);

  const time = new Float64Array(count);
  let n = 0;
  let ticks = 0;
  for (let i = 0; i < dv.getUint32(stts.start + 12); i++) {
    const many = dv.getUint32(stts.start + 16 + 8 * i);
    const step = dv.getUint32(stts.start + 20 + 8 * i);
    for (let k = 0; k < many && n < count; k++, ticks += step) time[n++] = ticks / scale;
  }

  const wide = stco.type === 'co64';
  const chunks = dv.getUint32(stco.start + 12);
  const runs = dv.getUint32(stsc.start + 12);
  const pos = new Float64Array(count);
  let sample = 0;
  let run = 0;
  for (let c = 0; c < chunks && sample < count; c++) {
    while (run + 1 < runs && dv.getUint32(stsc.start + 16 + 12 * (run + 1)) <= c + 1) run++;
    let at = wide
      ? Number(dv.getBigUint64(stco.start + 16 + 8 * c))
      : dv.getUint32(stco.start + 16 + 4 * c);
    for (let k = dv.getUint32(stsc.start + 20 + 12 * run); k > 0 && sample < count; k--) {
      pos[sample] = at;
      at += size[sample]!;
      sample++;
    }
  }
  return n === count && sample === count ? { ext, aac, time, pos, size } : null;
}

/** `moov`: the whole box, header included. */
export function parseMoov(moov: Uint8Array): Mp4Index {
  const dv = view(moov);
  const root: Box = { type: 'moov', start: 0, end: moov.length };
  const parts = inside(moov, root);
  const mvhd = find(parts, 'mvhd');
  let duration = 0;
  if (mvhd) {
    const long = moov[mvhd.start + 8] === 1;
    const scale = dv.getUint32(mvhd.start + (long ? 28 : 20));
    const ticks = long ? Number(dv.getBigUint64(mvhd.start + 32)) : dv.getUint32(mvhd.start + 24);
    duration = scale ? ticks / scale : 0;
  }
  const audio: Mp4Index['audio'] = [];
  for (const trak of parts.filter((p) => p.type === 'trak')) {
    const mdia = find(inside(moov, trak), 'mdia');
    const hdlr = mdia && find(inside(moov, mdia), 'hdlr');
    if (!mdia || !hdlr) continue;
    if (String.fromCharCode(...moov.subarray(hdlr.start + 16, hdlr.start + 20)) === 'soun')
      audio.push(trackOf(moov, mdia));
  }
  return { duration, audio };
}

/** The first piece of sound at or after `t`. */
export function sampleAt(track: Mp4Track, t: number): number {
  let a = 0;
  let b = track.time.length;
  while (a < b) {
    const m = (a + b) >> 1;
    if (track.time[m]! < t) a = m + 1;
    else b = m;
  }
  return a;
}

/** A file of sound alone from samples `from` to `to` (not included); `bytes` begin at `base`. */
export function soundFile(
  track: Mp4Track,
  from: number,
  to: number,
  bytes: Uint8Array,
  base: number,
): Uint8Array {
  const head = track.aac ? 7 : 0;
  let total = 0;
  for (let i = from; i < to; i++) total += head + track.size[i]!;
  const out = new Uint8Array(total);
  let p = 0;
  for (let i = from; i < to; i++) {
    const at = track.pos[i]! - base;
    const n = track.size[i]!;
    if (track.aac) {
      const { profile, rate, channels } = track.aac;
      const all = n + 7;
      out.set(
        [
          0xff,
          0xf1,
          (profile << 6) | (rate << 2) | (channels >> 2),
          ((channels & 3) << 6) | (all >> 11),
          (all >> 3) & 255,
          ((all & 7) << 5) | 31,
          0xfc,
        ],
        p,
      );
      p += 7;
    }
    out.set(bytes.subarray(at, at + n), p);
    p += n;
  }
  return out;
}
