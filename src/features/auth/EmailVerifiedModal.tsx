import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { SuccessMark } from '@/components/ui/SuccessMark';
import { useI18n } from '@/i18n/i18n';
import { useAuth } from './auth-context';
import { clearEmailWait, isAwaited, openedFromEmail } from './emailLink';

/** "Email verified", once the person is in after using the link from the email. */
export function EmailVerifiedModal() {
  const { t } = useI18n();
  const { session } = useAuth();
  const ref = useRef<HTMLDialogElement>(null);
  // Read on the first render: the router may change the address later.
  const [fromLink] = useState(openedFromEmail);
  const [dismissed, setDismissed] = useState(false);
  const email = session?.user.email;
  const open = !dismissed && !!email && (fromLink || isAwaited(email));

  useEffect(() => {
    if (open && !ref.current?.open) ref.current?.showModal();
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={ref}
      onClose={() => {
        clearEmailWait();
        setDismissed(true);
      }}
      aria-label={t('auth.verified.title')}
      className="cp-pop border-border bg-surface text-text m-auto w-[min(22rem,calc(100%-2rem))] rounded-2xl border p-6 shadow-2xl backdrop:bg-black/70"
    >
      <SuccessMark title={t('auth.verified.title')}>{t('auth.verified.body')}</SuccessMark>
      <Button className="mt-4 w-full" onClick={() => ref.current?.close()}>
        {t('auth.verified.continue')}
      </Button>
    </dialog>
  );
}
