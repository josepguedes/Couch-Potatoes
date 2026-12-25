import { heroButton } from '@/components/ui/heroButton';
import { NameBelow } from '@/components/ui/NameBelow';
import { Icon } from '@/features/player/icons';
import { useI18n } from '@/i18n/i18n';
import type { MediaType } from '@/lib/database.types';
import { useInWatchlist, useToggleWatchlist } from './hooks';

/** "+ A minha lista" / "✓ Na minha lista". */
export function WatchlistButton({
  tmdbId,
  mediaType,
  round,
}: {
  tmdbId: number;
  mediaType: MediaType;
  /** Just the icon. */
  round?: boolean;
}) {
  const { t } = useI18n();
  const saved = useInWatchlist(tmdbId, mediaType);
  const toggle = useToggleWatchlist();

  const label = t(saved ? 'watchlist.saved' : 'watchlist.add');

  return (
    <NameBelow name={round ? label : undefined}>
      <button
        type="button"
        aria-pressed={saved}
        onClick={() => toggle.mutate({ tmdbId, mediaType, add: !saved })}
        {...(round && { 'aria-label': label })}
        className={
          round
            ? saved
              ? heroButton.roundOn
              : heroButton.round
            : saved
              ? heroButton.glassOn
              : heroButton.glass
        }
      >
        <Icon name={saved ? 'check' : 'plus'} className="size-5" />
        {!round && label}
      </button>
    </NameBelow>
  );
}
