/** Which audio track plays: the film's original language by itself, or the one the viewer chose. */
import type { MediaInfo } from '@/features/addons/streamingServer';
import { baseLang } from './audioSources';
import { loadPrefs } from './prefs';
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
    // The same language from another region ("por" chosen, the file says "pt-BR").
    const near = want
      ? media.audio.findIndex((a) => a.lang && baseLang(a.lang) === baseLang(want))
      : -1;
    if (near >= 0) return near;
  }
  return originalAudioIndex(media, original);
}

const PICK = 'cp.player.audio.';

/** The language to look for among the sources: the viewer's, when it isn't the film's own. */
export function wantedAudioOf(
  pick: AudioPick | null,
  original: string | null | undefined,
): string | null {
  if (!pick?.lang) return null;
  const lang = baseLang(pick.lang);
  return lang === 'und' || (original && lang === baseLang(original)) ? null : lang;
}

export function loadAudioPick(titleKey: string): AudioPick | null {
  try {
    return JSON.parse(localStorage.getItem(PICK + titleKey) ?? 'null') as AudioPick | null;
  } catch {
    return null;
  }
}

/** What a title opens with: what was chosen for it, else the language preferred for them all. */
export function startingAudio(titleKey: string): AudioPick | null {
  const { audioLang } = loadPrefs('');
  return loadAudioPick(titleKey) ?? (audioLang ? { lang: audioLang, index: -1 } : null);
}

export function saveAudioPick(titleKey: string, pick: AudioPick): void {
  try {
    localStorage.setItem(PICK + titleKey, JSON.stringify(pick));
  } catch {
    // ignore
  }
}
