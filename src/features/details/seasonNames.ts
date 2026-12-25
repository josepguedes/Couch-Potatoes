import { useI18n } from '@/i18n/i18n';
import type { SeasonSummary } from '@/lib/tmdb/types';

/** Season 1 first; the specials (season 0) last. */
export const inOrder = (seasons: SeasonSummary[]) =>
  [...seasons].sort((a, b) => (a.season_number || 9999) - (b.season_number || 9999));

export function useSeasonName() {
  const { t } = useI18n();
  return (s: SeasonSummary) =>
    s.season_number === 0 ? s.name : `${t('details.season')} ${s.season_number}`;
}
