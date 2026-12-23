/**
 * Should the subtitle wait? A subtitle from another source can be seconds off, and lines that
 * show before people speak are worse than a short wait for the audio to measure it. It does
 * not wait when it is known to fit (made for this file, inside it, fitted to a track inside it,
 * or already measured), when the measurement failed, or for long.
 */
export type HoldState = {
  /** The audio can be measured for this subtitle at all. */
  canSync: boolean;
  /** Made for this file or release, or measured before. */
  knownInSync: boolean;
  /** The timing measured on the audio. */
  audioTiming: boolean;
  /** The timing fitted to a track inside the file. */
  trackTiming: boolean;
  syncFailed: boolean;
  syncErrored: boolean;
  /** The longest wait is over. */
  waitOver: boolean;
  /**
   * This file is known to be cut differently along the way, and the viewer has just come to a
   * stretch that has not been measured: what was measured elsewhere does not hold here.
   */
  awayFromMeasured?: boolean;
};

export const holdSubtitles = (s: HoldState): boolean =>
  Boolean(s.awayFromMeasured) ||
  (s.canSync &&
    !s.knownInSync &&
    !s.audioTiming &&
    !s.trackTiming &&
    !s.syncFailed &&
    !s.syncErrored &&
    !s.waitOver);
