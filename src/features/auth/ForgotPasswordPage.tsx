import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { useI18n } from '@/i18n/i18n';
import { supabase } from '@/lib/supabase';
import { authErrorKey } from './errors';
import { useAttemptLimit } from './useAttemptLimit';
import { field, useFormStatus } from './useFormStatus';

export function ForgotPasswordPage() {
  const { t } = useI18n();
  const { status, loading, start, fail, done } = useFormStatus();
  const limit = useAttemptLimit('forgot');

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = field(new FormData(event.currentTarget), 'email').trim();
    if (limit.wait > 0) return;
    limit.count();
    start();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    // Only surface errors the user can act on; otherwise always say "sent".
    const key = error ? authErrorKey(error) : null;
    if (
      key === 'auth.error.rateLimit' ||
      key === 'auth.error.emailLimit' ||
      key === 'error.network' ||
      key === 'auth.error.invalidEmail'
    ) {
      fail(key);
    } else {
      done();
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">{t('auth.forgot.title')}</h1>
        <p className="text-muted mt-1 text-sm">{t('auth.forgot.subtitle')}</p>
      </div>

      {status.kind === 'done' ? (
        <Alert tone="success">{t('auth.forgot.sent')}</Alert>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <TextField
            label={t('auth.email')}
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            autoFocus
          />
          {status.kind === 'error' && <Alert tone="error">{t(status.key)}</Alert>}
          {limit.wait > 0 && (
            <Alert tone="error">{t('auth.error.locked', { seconds: limit.wait })}</Alert>
          )}
          <Button type="submit" loading={loading} disabled={limit.wait > 0}>
            {t('auth.forgot.submit')}
          </Button>
        </form>
      )}

      <Link to="/login" className="text-muted hover:text-text text-center text-sm hover:underline">
        ← {t('auth.backToLogin')}
      </Link>
    </div>
  );
}
