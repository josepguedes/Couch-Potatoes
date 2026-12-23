/** Just enough of MP4 to hand ffmpeg's pieces to the browser: where the boxes are, and the codecs. */

export type Box = { type: string; start: number; end: number };

export function boxes(u8: Uint8Array): Box[] {
  const out: Box[] = [];
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let p = 0;
  while (p + 8 <= u8.length) {
    let size = dv.getUint32(p);
    const type = String.fromCharCode(u8[p + 4]!, u8[p + 5]!, u8[p + 6]!, u8[p + 7]!);
    if (size === 1) size = Number(dv.getBigUint64(p + 8));
    else if (size === 0) size = u8.length - p;
    if (size < 8) break;
    out.push({ type, start: p, end: p + size });
    p += size;
  }
  return out;
}

/** The `codecs="…"` of an initialization segment (video and audio). */
export function codecString(init: Uint8Array): string {
  const text = new TextDecoder('latin1').decode(init);
  const hex = (n: number) => n.toString(16).padStart(2, '0');
  let video = '';
  const avc = text.indexOf('avcC');
  if (avc > 0) video = `avc1.${hex(init[avc + 5]!)}${hex(init[avc + 6]!)}${hex(init[avc + 7]!)}`;
  const hvc = text.indexOf('hvcC');
  if (hvc > 0) {
    const b = init.subarray(hvc + 4);
    const profile = b[1]! & 31;
    const tier = (b[1]! >> 5) & 1;
    const compat = ((b[2]! << 24) | (b[3]! << 16) | (b[4]! << 8) | b[5]!) >>> 0;
    let reversed = 0;
    for (let k = 0; k < 32; k++) if (compat & (1 << k)) reversed |= 1 << (31 - k);
    const flags = [b[6]!, b[7]!, b[8]!, b[9]!, b[10]!, b[11]!];
    while (flags.length > 1 && flags[flags.length - 1] === 0) flags.pop();
    video = `hvc1.${profile}.${(reversed >>> 0).toString(16)}.${tier ? 'H' : 'L'}${b[12]}.${flags
      .map((x) => x.toString(16).toUpperCase())
      .join('.')}`;
  }
  const audio = text.includes('ec-3') ? 'ec-3' : text.includes('ac-3') ? 'ac-3' : 'mp4a.40.2';
  return [video, audio].filter(Boolean).join(',');
}
