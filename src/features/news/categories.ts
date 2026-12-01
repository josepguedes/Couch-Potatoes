import type { MessageKey } from '@/i18n/en';
import type { NewsCategory } from './useNews';

export const CATEGORY_KEY: Record<NewsCategory, MessageKey> = {
  movies: 'nav.movies',
  series: 'nav.series',
  anime: 'nav.anime',
};

/** Stories younger than this wear the "New" tag. */
export const FRESH_MS = 3 * 60 * 60 * 1000;
