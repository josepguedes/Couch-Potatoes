import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/i18n/i18n';
import type { Video } from '@/lib/tmdb/types';

/** Opens the trailer in a modal. Uses youtube-nocookie and only loads the player on click. */
export function TrailerButton({ video, title }: { video: Video; title: string }) {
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
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="bg-accent text-bg hover:bg-accent-strong inline-flex min-h-11 items-center gap-2 rounded-lg px-5 font-semibold"
      >
        <span aria-hidden>▶</span> {t('details.trailer')}
      </button>
      <dialog
        ref={dialog}
        onClose={() => setOpen(false)}
        onClick={(e) => e.target === dialog.current && setOpen(false)}
        aria-label={`${t('details.trailer')}: ${title}`}
        className="m-auto w-[min(92vw,1280px)] bg-transparent p-0 backdrop:bg-black/85"
      >
        <div className="flex justify-end pb-2">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-lg px-3 py-1.5 text-sm text-white hover:bg-white/10"
            autoFocus
          >
            ✕ {t('common.close')}
          </button>
        </div>
        {open && (
          <div className="aspect-video w-full overflow-hidden rounded-xl bg-black">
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
