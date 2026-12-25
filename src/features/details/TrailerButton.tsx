import { heroButton } from '@/components/ui/heroButton';
import { NameBelow } from '@/components/ui/NameBelow';
import { Icon } from '@/features/player/icons';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/i18n/i18n';
import type { Video } from '@/lib/tmdb/types';

/** Opens the trailer in a modal. Uses youtube-nocookie and only loads the player on click. */
export function TrailerButton({
  video,
  title,
  round,
}: {
  video: Video;
  title: string;
  /** Just the icon. */
  round?: boolean;
}) {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <>
      <NameBelow name={round ? t('details.trailer') : undefined}>
        <button
          type="button"
          onClick={() => setOpen(true)}
          {...(round && { 'aria-label': t('details.trailer') })}
          className={round ? heroButton.round : heroButton.glass}
        >
          <Icon name={round ? 'clapper' : 'play'} className="size-5" />
          {!round && t('details.trailer')}
        </button>
      </NameBelow>
      <dialog
        ref={dialog}
        onClose={() => setOpen(false)}
        onClick={(e) => e.target === dialog.current && setOpen(false)}
        aria-label={`${t('details.trailer')}: ${title}`}
        className="app:backdrop:bg-bg/90 app:backdrop:backdrop-blur-md m-auto w-[min(92vw,1280px)] bg-transparent p-0 backdrop:bg-black/85"
      >
        <div className="flex justify-end pb-2">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="app:rounded-full app:bg-text/10 app:px-5 app:py-2.5 app:font-semibold app:hover:bg-text/20 rounded-lg px-3 py-1.5 text-sm text-white hover:bg-white/10"
            autoFocus
          >
            ✕ {t('common.close')}
          </button>
        </div>
        {open && (
          <div className="app:rounded-3xl aspect-video w-full overflow-hidden rounded-xl bg-black">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.key)}?autoplay=1&rel=0`}
              title={video.name || title}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              className="size-full"
            />
          </div>
        )}
      </dialog>
    </>
  );
}
