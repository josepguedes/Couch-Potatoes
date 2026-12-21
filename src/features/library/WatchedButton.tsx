import { heroButton } from '@/components/ui/heroButton';
import { Icon } from '@/features/player/icons';
import { useI18n } from '@/i18n/i18n';
import { useRemoveProgress, useTitleProgress, useWatched } from './hooks';

/** "Marcar como visto" / "✓ Visto", for a film (episodes have theirs in the list). */
export function WatchedButton({ tmdbId }: { tmdbId: number }) {
  const { t } = useI18n();
  const { isSeen, setSeen } = useWatched(tmdbId, 'movie');
  const inProgress = useTitleProgress(tmdbId, 'movie');
  const removeProgress = useRemoveProgress();
  const seen = isSeen();

  return (
    <button
      type="button"
      aria-pressed={seen}
      onClick={() => {
        setSeen(!seen);
        // Seen is no longer something to continue.
        if (!seen && inProgress) removeProgress.mutate({ tmdbId, mediaType: 'movie' });
      }}
      className={seen ? heroButton.glassOn : heroButton.glass}
    >
      <Icon name="check" className="size-5" />
      {t(seen ? 'watched.done' : 'watched.mark')}
    </button>
  );
}
