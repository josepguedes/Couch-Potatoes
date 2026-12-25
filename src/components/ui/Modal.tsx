import { useEffect, useRef, type ReactNode } from 'react';
import { NavIcon } from '@/components/NavIcons';
import { useI18n } from '@/i18n/i18n';

/** A centred dialog over a dimmed page. Mount it to open it; Escape or a click outside closes it. */
export function Modal({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-label={label}
      className="cp-dialog border-border bg-surface text-text m-auto w-[min(26rem,calc(100%-2rem))] animate-[cp-appear_.25s_ease-out] rounded-3xl border p-0 shadow-2xl backdrop:bg-black/70"
    >
      <div className="relative flex flex-col items-center p-7 text-center sm:p-8">
        {children}
        {/* Last, so that opening the dialog lands on its own button. */}
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          className="text-muted hover:text-text hover:bg-text/10 absolute top-3 right-3 grid size-10 place-items-center rounded-full transition-colors"
        >
          <NavIcon name="close" className="size-4.5" />
        </button>
      </div>
    </dialog>
  );
}
