import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { useI18n } from '@/i18n/i18n';
import { supabase } from '@/lib/supabase';
import { authErrorKey } from './errors';
import { markSignedIn } from './sessionPolicy';
import { useAttemptLimit } from './useAttemptLimit';
import { field, useFormStatus } from './useFormStatus';

type Props = {
  email: string;
  /** Where to go once the code is accepted. */
  next: string;
  onResend: () => Promise<{ error: unknown }>;
  /** Back to the email field, for a mistyped address. */
  onBack: () => void;
};

/**
 * The code from the email, typed here. A link would open in the browser, which leaves the
 * desktop app signed out.
 */
export function CodeForm({ email, next, onResend, onBack }: Props) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { status, loading, start, fail } = useFormStatus();
  const limit = useAttemptLimit('code');
  const [resent, setResent] = useState<'idle' | 'sending' | 'sent'>('idle');

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // People paste codes with spaces around or in the middle.
    const token = field(new FormData(event.currentTarget), 'code').replace(/\D/g, '');
    if (limit.wait > 0) return;
    start();
    try {
      // 'email' covers both the sign-up confirmation code and the sign-in code.
      const { error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
      if (error) throw error;
      limit.reset();
      markSignedIn();
      navigate(next, { replace: true });
    } catch (err) {
      limit.count();
      const key = authErrorKey(err);
      // Supabase answers "expired" for a wrong code too.
      fail(key === 'auth.error.linkExpired' ? 'auth.error.badCode' : key);
    }
  }

  async function resend() {
    setResent('sending');
    const { error } = await onResend();
    if (error) {
      setResent('idle');
      fail(authErrorKey(error));
    } else {
      setResent('sent');
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <p className="text-muted text-sm">{t('auth.code.sentTo', { email })}</p>
      <TextField
        label={t('auth.code.label')}
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        required
        autoFocus
      />
      {status.kind === 'error' && <Alert tone="error">{t(status.key)}</Alert>}
      {limit.wait > 0 && (
        <Alert tone="error">{t('auth.error.locked', { seconds: limit.wait })}</Alert>
      )}
      {resent === 'sent' && <Alert tone="success">{t('auth.code.resent')}</Alert>}
      <Button type="submit" loading={loading} disabled={limit.wait > 0}>
        {t('auth.code.submit')}
      </Button>
      <Button
        type="button"
        variant="secondary"
        loading={resent === 'sending'}
        disabled={resent === 'sent'}
        onClick={() => void resend()}
      >
        {t('auth.code.resend')}
      </Button>
      <button
        type="button"
        onClick={onBack}
        className="text-muted hover:text-text text-sm underline-offset-2 hover:underline"
      >
        {t('auth.code.otherEmail')}
      </button>
    </form>
  );
}
