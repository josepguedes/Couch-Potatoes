import { describe, expect, it } from 'vitest';
import { planFix, shouldTryAnother, type FixContext } from './report';

const ctx = (over: Partial<FixContext> = {}): FixContext => ({
  sourcesLeft: 8,
  subtitlesLeft: 2,
  subtitleInFile: false,
  canSyncAudio: true,
  ...over,
});

describe('planFix', () => {
  it('bans a wrong film or episode and moves on, searching other ids when few are left', () => {
    expect(planFix('wrongTitle', ctx())).toEqual(['banSource', 'nextSource']);
    expect(planFix('wrongTitle', ctx({ sourcesLeft: 1 }))).toEqual([
      'banSource',
      'findOtherIds',
      'nextSource',
    ]);
  });

  it('treats no sound and a video that will not play like a bad source', () => {
    expect(planFix('noAudio', ctx())).toEqual(['banSource', 'nextSource']);
    expect(planFix('wontPlay', ctx({ sourcesLeft: 0 }))).toEqual([
      'banSource',
      'findOtherIds',
      'nextSource',
    ]);
  });

  it('bans wrong subtitles and tries another file, or the other sources when none is left', () => {
    expect(planFix('wrongSubtitles', ctx())).toEqual(['banSubtitle', 'nextSubtitle']);
    expect(planFix('wrongSubtitles', ctx({ subtitlesLeft: 0 }))).toEqual([
      'banSubtitle',
      'exploreSources',
    ]);
  });

  it('syncs out-of-sync subtitles to the audio, except tracks inside the file', () => {
    expect(planFix('subtitleSync', ctx())).toEqual(['syncAudio']);
    expect(planFix('subtitleSync', ctx({ subtitleInFile: true }))).toEqual(['nextSubtitle']);
    expect(planFix('subtitleSync', ctx({ canSyncAudio: false, subtitlesLeft: 0 }))).toEqual([
      'exploreSources',
    ]);
  });
});

describe('shouldTryAnother', () => {
  it('asks for another subtitle only when the sync was unsure and there is one', () => {
    expect(shouldTryAnother(false, 1)).toBe(true);
    expect(shouldTryAnother(true, 1)).toBe(false);
    expect(shouldTryAnother(false, 0)).toBe(false);
  });
});
