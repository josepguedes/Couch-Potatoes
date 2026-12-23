import { describe, expect, it } from 'vitest';
import { holdSubtitles, type HoldState } from './subtitleHold';

const waiting: HoldState = {
  canSync: true,
  knownInSync: false,
  audioTiming: false,
  trackTiming: false,
  syncFailed: false,
  syncErrored: false,
  waitOver: false,
};

describe('holdSubtitles (I Am Frankie from an addon: seconds off until measured)', () => {
  it('waits for the audio while nothing says the subtitle fits', () => {
    expect(holdSubtitles(waiting)).toBe(true);
  });

  it.each([
    ['it was made for this file', { knownInSync: true }],
    ['the audio has measured it', { audioTiming: true }],
    ['it fits a track inside the file', { trackTiming: true }],
    ['the measurement failed', { syncFailed: true }],
    ['the request broke', { syncErrored: true }],
    ['the longest wait is over', { waitOver: true }],
    ['there is no way to measure it', { canSync: false }],
  ])('shows it when %s', (_what, change) => {
    expect(holdSubtitles({ ...waiting, ...change })).toBe(false);
  });

  it('waits again after skipping to a stretch not measured yet, in a file cut differently', () => {
    expect(
      holdSubtitles({ ...waiting, audioTiming: true, knownInSync: false, awayFromMeasured: true }),
    ).toBe(true);
  });
});
