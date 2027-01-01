import type { MessageKey } from '@/i18n/en';
import type { SectionId } from '@/lib/database.types';

/** The sections that can be put under maintenance, in the order of the menu. */
export const SECTIONS: { id: SectionId; label: MessageKey }[] = [
  { id: 'home', label: 'nav.home' },
  { id: 'movies', label: 'nav.movies' },
  { id: 'series', label: 'nav.series' },
  { id: 'anime', label: 'nav.anime' },
  { id: 'sports', label: 'nav.sports' },
  { id: 'tv', label: 'nav.tv' },
];
