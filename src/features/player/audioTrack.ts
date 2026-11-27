/** The film's original audio: pick that track, never a dub, and never let the viewer swap it. */
import type { MediaInfo } from '@/features/addons/streamingServer';
import { normalizeLang } from './subtitles';

/**
 * Index of the audio track in the film's original language (`original` is TMDB's
 * `original_language`, e.g. "en", "ja"). 0 (the file's first track) when the language is
 * unknown, the tracks aren't tagged, or none matches.
 */
export function originalAudioIndex(
  media: Pick<MediaInfo, 'audio'> | null | undefined,
  original: string | null | undefined,
): number {
  if (!media || !original || media.audio.length < 2) return 0;
  const want = normalizeLang(original);
  const i = media.audio.findIndex((a) => a.lang && normalizeLang(a.lang) === want);
  return i > 0 ? i : 0;
}
