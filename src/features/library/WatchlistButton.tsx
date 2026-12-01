import { heroButton } from '@/components/ui/heroButton';
import { Icon } from '@/features/player/icons';
import { useI18n } from '@/i18n/i18n';
import type { MediaType } from '@/lib/database.types';
import { useInWatchlist, useToggleWatchlist } from './hooks';

/** "+ A minha lista" / "✓ Na minha lista". */
export function WatchlistButton({ tmdbId, mediaType }: { tmdbId: number; mediaType: MediaType }) {
  const { t } = useI18n();
  const saved = useInWatchlist(tmdbId, mediaType);
  const toggle = useToggleWatchlist();

  return (
    <button
      type="button"
      aria-pressed={saved}
      onClick={() => toggle.mutate({ tmdbId, mediaType, add: !saved })}
      className={saved ? heroButton.glassOn : heroButton.glass}
    >
      <Icon name={saved ? 'check' : 'plus'} className="size-5" />
      {t(saved ? 'watchlist.saved' : 'watchlist.add')}
    </button>
  );
}
