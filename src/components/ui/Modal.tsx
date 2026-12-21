import { useEffect, useRef, type ReactNode } from 'react';

/** A centred dialog over a dimmed page. Mount it to open it; Escape closes it. */
export function Modal({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label={label}
      className="cp-pop border-border bg-surface text-text m-auto w-[min(22rem,calc(100%-2rem))] rounded-2xl border p-6 shadow-2xl backdrop:bg-black/70"
    >
      {children}
    </dialog>
  );
}
