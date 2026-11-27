import { describe, expect, it } from 'vitest';
import {
  fpsScale,
  parseRelease,
  scoreSubtitle,
  sourceHasSynced,
  streamMentions,
} from './subtitleMatch';

describe('parseRelease', () => {
  it('reads group, source and edition', () => {
    const r = parseRelease('Dune.Part.Two.2024.Extended.1080p.WEB-DL.DDP5.1.H.264-FLUX.mkv');
    expect(r.group).toBe('flux');
    expect(r.source).toBe('web');
    expect([...r.editions]).toEqual(['extended']);
  });
  it('tolerates a language suffix after the group', () => {
    expect(parseRelease('Movie.2020.720p.BluRay.x264-SPARKS.pt-br.srt').group).toBe('sparks');
    expect(parseRelease('Movie.2020.720p.BluRay.x264-SPARKS.srt').source).toBe('bluray');
  });
  it('knows YTS releases', () => {
    expect(parseRelease('Movie (2020) [1080p] [YTS.MX]').group).toBe('yts');
  });
  it('copes with names that say nothing', () => {
    expect(parseRelease('sawshank_redemption_engl.srt')).toMatchObject({
      group: null,
      source: null,
    });
  });
});

describe('scoreSubtitle', () => {
  const video = { fileName: 'Show.S01E02.1080p.WEB-DL.DDP5.1.H.264-NTb.mkv', fps: 23.976 };

  it('trusts tracks in the file, hash matches and stream subtitles', () => {
    expect(scoreSubtitle({ url: '', lang: 'pt', inFile: true }, video).synced).toBe(true);
    expect(scoreSubtitle({ url: '', lang: 'pt', match: 'hash' }, video).synced).toBe(true);
    expect(scoreSubtitle({ url: '', lang: 'pt', fromStream: true }, video).synced).toBe(true);
  });
  it('treats the same release at another resolution as in sync', () => {
    const sub = { url: '', lang: 'pt', fileName: 'Show.S01E02.720p.WEB-DL.H.264-NTb.srt' };
    expect(scoreSubtitle(sub, video).synced).toBe(true);
  });
  it('ranks another release lower', () => {
    const same = scoreSubtitle(
      { url: '', lang: 'pt', fileName: 'Show.S01E02.720p.WEB-DL-NTb.srt' },
      video,
    );
    const other = scoreSubtitle(
      { url: '', lang: 'pt', fileName: 'Show.S01E02.HDTV.x264-LOL.srt', fps: 25 },
      video,
    );
    expect(other.synced).toBe(false);
    expect(other.score).toBeLessThan(same.score);
  });
  it('penalises another cut', () => {
    const plain = scoreSubtitle(
      { url: '', lang: 'pt', fileName: 'Movie.2020.BluRay-X.srt' },
      {
        fileName: 'Movie.2020.Extended.BluRay-X.mkv',
      },
    );
    // Same group and source, but another cut: not in sync.
    expect(plain.synced).toBe(false);
  });
});

describe('fpsScale', () => {
  it('converts film to PAL and back', () => {
    expect(fpsScale(23.976, 25)).toBeCloseTo(0.959, 3);
    expect(fpsScale(25, 23.976)).toBeCloseTo(1.0427, 3);
  });
  it('ignores matching or nonsense rates', () => {
    expect(fpsScale(23.98, 23.976)).toBeNull();
    expect(fpsScale(undefined, 25)).toBeNull();
    expect(fpsScale(15, 25)).toBeNull();
  });
});

describe('sourceHasSynced', () => {
  const video = { fileName: 'Movie.2020.1080p.WEB-DL-NTb.mkv' };
  it('accepts embedded, stream and matching subtitles in the language', () => {
    expect(sourceHasSynced('pt', { embedded: ['por'], video })).toBe(true);
    expect(sourceHasSynced('pt', { streamSubs: [{ url: '', lang: 'pt' }], video })).toBe(true);
    expect(
      sourceHasSynced('pt', {
        subs: [{ url: '', lang: 'por', fileName: 'Movie.2020.720p.WEB-DL-NTb.srt' }],
        video,
      }),
    ).toBe(true);
  });
  it('refuses other languages and other releases', () => {
    expect(sourceHasSynced('pt', { embedded: ['eng'], video })).toBe(false);
    expect(
      sourceHasSynced('pt', {
        subs: [{ url: '', lang: 'por', fileName: 'Movie.2020.DVDRip-OLD.srt' }],
        video,
      }),
    ).toBe(false);
  });
});

describe('streamMentions', () => {
  it('spots flags, words and multi-sub', () => {
    expect(streamMentions({ title: 'Movie 1080p 🇵🇹' }, 'pt')).toBe(true);
    expect(streamMentions({ title: 'Movie MULTi-SUBS 1080p' }, 'pt')).toBe(true);
    expect(streamMentions({ title: 'Movie 1080p 🇬🇧' }, 'pt')).toBe(false);
  });
});
