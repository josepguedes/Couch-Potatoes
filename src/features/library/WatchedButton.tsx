import { heroButton } from '@/components/ui/heroButton';
import { NameBelow } from '@/components/ui/NameBelow';
import { Icon } from '@/features/player/icons';
import { useI18n } from '@/i18n/i18n';
import { useRemoveProgress, useTitleProgress, useWatched } from './hooks';

/** "Marcar como visto" / "✓ Visto", for a film (episodes have theirs in the list). */
export function WatchedButton({ tmdbId, round }: { tmdbId: number; round?: boolean }) {
  const { t } = useI18n();
  const { isSeen, setSeen } = useWatched(tmdbId, 'movie');
  const inProgress = useTitleProgress(tmdbId, 'movie');
  const removeProgress = useRemoveProgress();
  const seen = isSeen();

  const label = t(seen ? 'watched.done' : 'watched.mark');

  return (
    <NameBelow name={round ? label : undefined}>
      <button
        type="button"
        aria-pressed={seen}
        onClick={() => {
          setSeen(!seen);
          // Seen is no longer something to continue.
          if (!seen && inProgress) removeProgress.mutate({ tmdbId, mediaType: 'movie' });
        }}
        {...(round && { 'aria-label': label })}
        className={
          round
            ? seen
              ? heroButton.roundOn
              : heroButton.round
            : seen
              ? heroButton.glassOn
              : heroButton.glass
        }
      >
        <Icon name={round ? 'eye' : 'check'} className="size-5" />
        {!round && label}
      </button>
    </NameBelow>
  );
}
