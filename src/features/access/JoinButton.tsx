import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { SuccessMark } from '@/components/ui/SuccessMark';
import { useAuth } from '@/features/auth/auth-context';
import { useMyProfile } from '@/features/profiles/hooks';
import { useI18n } from '@/i18n/i18n';
import { accessOf } from './access';
import { useRequestAccess } from './useRequestAccess';

/**
 * "Join the waiting list": signing up for a visitor; for a signed-in account it sends the request
 * and says where it stands.
 */
export function JoinButton({ className }: { className: string }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const { data: profile } = useMyProfile();
  const request = useRequestAccess();
  const [open, setOpen] = useState(false);

  if (!user || !profile) {
    return (
      <Link to="/signup" className={className}>
        {t('landing.hero.join')}
      </Link>
    );
  }
  const access = accessOf(profile);
  // Already in: there is nothing to join.
  if (access === 'member') return null;

  const click = () => {
    setOpen(true);
    if (access === 'none') request.mutate();
  };

  return (
    <>
      <button type="button" className={className} onClick={click} disabled={request.isPending}>
        {t(access === 'none' ? 'landing.hero.join' : 'access.status')}
      </button>
      {open && !request.isPending && (
        <Modal label={t('access.title')} onClose={() => setOpen(false)}>
          {request.isError ? (
            <Alert tone="error">{t('error.generic')}</Alert>
          ) : access === 'rejected' || access === 'banned' ? (
            <Alert tone="error">{t('download.locked.rejected')}</Alert>
          ) : (
            <SuccessMark title={t('access.sent.title')}>{t('access.sent.body')}</SuccessMark>
          )}
          <Button className="mt-6 w-full" autoFocus onClick={() => setOpen(false)}>
            {t('access.ok')}
          </Button>
        </Modal>
      )}
    </>
  );
}
