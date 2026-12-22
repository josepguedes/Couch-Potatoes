/**
 * The checks a source passes before the viewer sees it: it plays, it has sound the browser
 * decodes, and its subtitles are settled (found, or known not to exist anywhere). They run
 * behind the loader; a source that fails one is swapped for the next, silently.
 */

/**
 * How long the checks may take once a source is playing, before it is shown anyway. Measured
 * on a Windows PC with a remote file: matching the subtitles to the sound took over 20 s there,
 * so a long wait only held back a video that was ready; subtitles that come later just join in.
 */
export const PREFLIGHT_MAX_MS = 5_000;

/** Seconds of playback after which the browser has decoded enough audio to tell. */
export const AUDIO_CHECK_SECONDS = 2;

export type AudioVerdict = 'ok' | 'none' | 'undecodable';

/**
 * `fileHasAudio`: the server's reading of the file (null when unknown); `decoded`: whether
 * the browser decoded any audio (null when it can't say). Unknown counts as fine.
 */
export function audioVerdict(p: {
  fileHasAudio: boolean | null;
  decoded: boolean | null;
}): AudioVerdict {
  if (p.fileHasAudio === false) return 'none';
  if (p.decoded === false) return 'undecodable';
  return 'ok';
}

/**
 * Are the subtitles settled, so showing the video now won't be followed by a source switch
 * or by subtitles popping in? True when none are wanted, or when the search for a source
 * that has them is over and the chosen file is loaded (or couldn't be).
 */
export function subtitlesSettled(p: {
  wanted: boolean;
  /** Does this source have synced subtitles in the wanted language? null: still finding out. */
  synced: boolean | null;
  exploring: boolean;
  status: 'checking' | 'extracting' | 'failed' | null;
  hasActiveFile: boolean;
  fileLoaded: boolean;
  fileFailed: boolean;
}): boolean {
  if (!p.wanted) return true;
  if (p.synced === null || p.exploring) return false;
  if (p.status === 'checking' || p.status === 'extracting') return false;
  return !p.hasActiveFile || p.fileLoaded || p.fileFailed;
}
