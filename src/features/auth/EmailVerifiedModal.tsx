import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { SuccessMark } from '@/components/ui/SuccessMark';
import { useI18n } from '@/i18n/i18n';
import { useAuth } from './auth-context';
import { clearEmailWait, isAwaited, openedFromEmail } from './emailLink';

/** "Email verified", once the person is in after using the link from the email. */
export function EmailVerifiedModal() {
  const { t } = useI18n();
  const { session } = useAuth();
  // Read on the first render: the router may change the address later.
  const [fromLink] = useState(openedFromEmail);
  const [dismissed, setDismissed] = useState(false);
  const email = session?.user.email;
  const open = !dismissed && !!email && (fromLink || isAwaited(email));

  if (!open) return null;

  const close = () => {
    clearEmailWait();
    setDismissed(true);
  };

  return (
    <Modal label={t('auth.verified.title')} onClose={close}>
      <SuccessMark title={t('auth.verified.title')}>{t('auth.verified.body')}</SuccessMark>
      <Button className="mt-6 w-full" autoFocus onClick={close}>
        {t('auth.verified.continue')}
      </Button>
    </Modal>
  );
}
