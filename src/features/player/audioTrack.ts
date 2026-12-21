/** Which audio track plays: the film's original language by itself, or the one the viewer chose. */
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

/** What the viewer chose for a title: the language, and the position for untagged files. */
export type AudioPick = { lang: string | null; index: number };

/**
 * The viewer's track, found again in this file (another source or episode may order them
 * differently); without a choice, or when the file doesn't have it, the original language.
 */
export function audioIndexFor(
  media: Pick<MediaInfo, 'audio'> | null | undefined,
  pick: AudioPick | null,
  original: string | null | undefined,
): number {
  if (media && pick) {
    const want = pick.lang && normalizeLang(pick.lang);
    const same = (a: { lang?: string | null }) =>
      want ? Boolean(a.lang) && normalizeLang(a.lang!) === want : !a.lang;
    if (media.audio[pick.index] && same(media.audio[pick.index]!)) return pick.index;
    const i = want ? media.audio.findIndex(same) : -1;
    if (i >= 0) return i;
  }
  return originalAudioIndex(media, original);
}

const PICK = 'cp.player.audio.';

export function loadAudioPick(titleKey: string): AudioPick | null {
  try {
    return JSON.parse(localStorage.getItem(PICK + titleKey) ?? 'null') as AudioPick | null;
  } catch {
    return null;
  }
}

export function saveAudioPick(titleKey: string, pick: AudioPick): void {
  try {
    localStorage.setItem(PICK + titleKey, JSON.stringify(pick));
  } catch {
    // ignore
  }
}
