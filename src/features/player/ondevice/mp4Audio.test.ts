import { describe, expect, it } from 'vitest';
import { sampleAt, soundFile, type Mp4Track } from './mp4Audio';

const track: Mp4Track = {
  ext: 'aac',
  aac: { profile: 1, rate: 4, channels: 2 },
  time: Float64Array.from([0, 0.5, 1]),
  pos: Float64Array.from([100, 110, 120]),
  size: Uint32Array.from([4, 4, 4]),
};

describe('the sound of an MP4', () => {
  it('finds the first piece from a time on', () => {
    expect(sampleAt(track, 0)).toBe(0);
    expect(sampleAt(track, 0.6)).toBe(2);
    expect(sampleAt(track, 9)).toBe(3);
  });

  it('puts an AAC header, with the length, in front of each piece', () => {
    const bytes = Uint8Array.from({ length: 24 }, (_, i) => i);
    const file = soundFile(track, 1, 3, bytes, 100);
    expect(file.length).toBe(22);
    expect([...file.slice(0, 2)]).toEqual([0xff, 0xf1]);
    // 7 bytes of header and 4 of sound, written across three bytes.
    expect(((file[3]! & 3) << 11) | (file[4]! << 3) | (file[5]! >> 5)).toBe(11);
    expect([...file.slice(7, 11)]).toEqual([10, 11, 12, 13]);
    expect([...file.slice(18)]).toEqual([20, 21, 22, 23]);
  });
});
