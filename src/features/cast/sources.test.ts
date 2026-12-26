import { describe, expect, it } from 'vitest';
import type { RankedStream } from '@/features/player/ranking';
import { tvSources } from './sources';

const s = (href: string, over: object = {}, info: object = {}) =>
  ({ href, kind: 'direct', score: 100, info: { cached: true, ...info }, ...over }) as RankedStream;

describe('the sources for the television', () => {
  it('are links to files, the one playing first', () => {
    const list = [
      s('magnet', { kind: 'torrent' }),
      s('https://a/1.mkv'),
      s('http://192.168.1.5/2.mkv'),
      s('https://b/3.mkv'),
      s('https://c/failed.mkv', { score: -1500 }),
      s('https://d/wrong.mkv', { score: -1500 }),
    ];
    expect(tvSources(list, 'https://b/3.mkv', new Set(['https://d/wrong.mkv']))).toEqual([
      'https://b/3.mkv',
      'https://a/1.mkv',
      'https://c/failed.mkv',
    ]);
  });
  it('leaves the ones with silent audio for last, even the one playing', () => {
    const list = [s('https://a/dts.mkv', {}, { undecodableAudio: true }), s('https://b/aac.mkv')];
    expect(tvSources(list, 'https://a/dts.mkv')).toEqual([
      'https://b/aac.mkv',
      'https://a/dts.mkv',
    ]);
  });
});
