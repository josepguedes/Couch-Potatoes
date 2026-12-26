/** What the menu of the player offers, here and on a television. */
import type { MessageKey } from '@/i18n/en';
import type { SubtitleSize } from './prefs';
import type { Problem } from './report';

export const PROBLEMS: [Problem, MessageKey][] = [
  ['wrongTitle', 'player.problem.wrongTitle'],
  ['wrongSubtitles', 'player.problem.wrongSubtitles'],
  ['subtitleSync', 'player.problem.subtitleSync'],
  ['noAudio', 'player.problem.noAudio'],
  ['wontPlay', 'player.problem.wontPlay'],
];

/** Languages of other sources listed before "more languages" is pressed. */
export const FEW_AUDIOS = 4;
export const SIZES: SubtitleSize[] = ['s', 'm', 'l', 'xl'];
