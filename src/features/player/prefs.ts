/** Player preferences, remembered per browser. */
export type SubtitleSize = 's' | 'm' | 'l' | 'xl';

/** How the picture fills the screen: whole picture, cropped to fill, or stretched to fill. */
export type VideoFit = 'fit' | 'fill' | 'stretch';
export const VIDEO_FITS: VideoFit[] = ['fit', 'fill', 'stretch'];
export const VIDEO_FIT_CLASS: Record<VideoFit, string> = {
  fit: 'object-contain',
  fill: 'object-cover',
  stretch: 'object-fill',
};

export type PlayerPrefs = {
  /** Preferred subtitle language (normalised, e.g. "pt"), or "" for off. */
  subtitleLang: string;
  /** Audio language tried first in every title ("pt"), or "" for the film's own. */
  audioLang: string;
  subtitleSize: SubtitleSize;
  subtitleBackground: boolean;
  videoFit: VideoFit;
  volume: number;
  muted: boolean;
};

const KEY = 'cp.player.prefs';

export function loadPrefs(uiLang: string): PlayerPrefs {
  const defaults: PlayerPrefs = {
    subtitleLang: uiLang === 'pt' ? 'pt' : '',
    audioLang: '',
    subtitleSize: 'm',
    subtitleBackground: false,
    videoFit: 'fit',
    volume: 1,
    muted: false,
  };
  try {
    return {
      ...defaults,
      ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<PlayerPrefs>),
    };
  } catch {
    return defaults;
  }
}

export function savePrefs(p: PlayerPrefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // ignore
  }
}

export const SUBTITLE_SIZES: Record<SubtitleSize, string> = {
  s: 'text-base sm:text-lg lg:text-xl [@media(max-height:500px)]:text-base!',
  m: 'text-lg sm:text-2xl lg:text-3xl [@media(max-height:500px)]:text-lg!',
  l: 'text-xl sm:text-3xl lg:text-4xl [@media(max-height:500px)]:text-xl!',
  xl: 'text-2xl sm:text-4xl lg:text-5xl [@media(max-height:500px)]:text-2xl!',
};
