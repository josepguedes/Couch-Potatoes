/**
 * "Report a problem": what the viewer says is wrong decides what the player tries to put it
 * right by itself. This only plans (so it can be tested); the player carries the steps out.
 */

export type Problem = 'wrongTitle' | 'wrongSubtitles' | 'subtitleSync' | 'noAudio' | 'wontPlay';

export type Step =
  /** Never offer this source again for this title. */
  | 'banSource'
  /** Look for the title under the other ids Stremio knows it by, and add what is found. */
  | 'findOtherIds'
  /** Move on to the next best source. */
  | 'nextSource'
  /** Never offer this subtitle file again for this title. */
  | 'banSubtitle'
  | 'nextSubtitle'
  /** Line the subtitles up with the film's audio. */
  | 'syncAudio'
  /** No other subtitle here: let the player look through the other sources. */
  | 'exploreSources';

export type FixContext = {
  /** Sources still to try after the one playing. */
  sourcesLeft: number;
  /** Subtitle files left in the language on screen, besides the one showing. */
  subtitlesLeft: number;
  /** The subtitle on screen is a track inside the video (already in sync by definition). */
  subtitleInFile: boolean;
  /** The streaming server can read the audio. */
  canSyncAudio: boolean;
};

/** Few sources left: more are looked for under the other ids before they run out. */
const LOW = 3;

export function planFix(problem: Problem, ctx: FixContext): Step[] {
  switch (problem) {
    // Not the film or episode asked for: that source is wrong for good, and when the first
    // id may itself be the wrong one, the other ids are searched.
    case 'wrongTitle':
      return [
        'banSource',
        ...(ctx.sourcesLeft < LOW ? (['findOtherIds'] as const) : []),
        'nextSource',
      ];
    case 'noAudio':
    case 'wontPlay':
      return [
        'banSource',
        ...(ctx.sourcesLeft < 2 ? (['findOtherIds'] as const) : []),
        'nextSource',
      ];
    case 'wrongSubtitles':
      return ['banSubtitle', ctx.subtitlesLeft > 0 ? 'nextSubtitle' : 'exploreSources'];
    case 'subtitleSync':
      // A track inside the file can't be out of sync with it: another subtitle is the answer.
      if (ctx.subtitleInFile || !ctx.canSyncAudio) {
        return ctx.subtitlesLeft > 0 ? ['nextSubtitle'] : ['exploreSources'];
      }
      return ['syncAudio'];
  }
}

/** Does a sync that could not tell (or not trust itself) call for another subtitle? */
export const shouldTryAnother = (confident: boolean, subtitlesLeft: number) =>
  !confident && subtitlesLeft > 0;
