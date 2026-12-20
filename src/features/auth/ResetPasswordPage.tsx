import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { TextField } from '@/components/ui/TextField';
import { useI18n } from '@/i18n/i18n';
import { homePath } from '@/lib/desktop';
import { supabase } from '@/lib/supabase';
import { useAuth } from './auth-context';
import { authErrorKey } from './errors';
import { field, MIN_PASSWORD_LENGTH, useFormStatus } from './useFormStatus';

/** Landing page for the password-recovery email link (the link signs the user in). */
export function ResetPasswordPage() {
  const { t } = useI18n();
  const { session, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const { status, loading, start, fail, done } = useFormStatus();
  const [mismatch, setMismatch] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = field(form, 'password');
    if (password !== field(form, 'confirm')) {
      setMismatch(true);
      return;
    }
    setMismatch(false);
    start();
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return fail(authErrorKey(error));
    done();
    setTimeout(() => navigate(homePath, { replace: true }), 1500);
  }

  if (authLoading) {
    return (
      <div className="text-accent grid place-items-center py-8">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">{t('auth.reset.title')}</h1>

      {!session ? (
        <>
          <Alert tone="error">{t('auth.error.linkExpired')}</Alert>
          <Link to="/forgot-password" className="text-accent text-center text-sm hover:underline">
            {t('auth.forgot.title')}
          </Link>
        </>
      ) : status.kind === 'done' ? (
        <Alert tone="success">{t('auth.reset.success')}</Alert>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <TextField
            label={t('auth.newPassword')}
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            hint={t('auth.passwordHint', { min: MIN_PASSWORD_LENGTH })}
            autoFocus
          />
          <TextField
            label={t('auth.confirmPassword')}
            name="confirm"
            type="password"
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            error={mismatch ? t('auth.error.passwordMismatch') : undefined}
          />
          {status.kind === 'error' && <Alert tone="error">{t(status.key)}</Alert>}
          <Button type="submit" loading={loading}>
            {t('auth.reset.submit')}
          </Button>
        </form>
      )}
    </div>
  );
}
