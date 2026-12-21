import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { StrengthMeter } from '@/components/ui/StrengthMeter';
import { TextField } from '@/components/ui/TextField';
import { useI18n } from '@/i18n/i18n';
import { supabase } from '@/lib/supabase';
import { awaitEmail, emailRedirect } from './emailLink';
import { authErrorKey } from './errors';
import { inDesktopApp } from '@/lib/desktop';
import { afterLoginPath } from './redirect';
import { markSignedIn } from './sessionPolicy';
import { useAttemptLimit } from './useAttemptLimit';
import { WaitingForEmail } from './WaitingForEmail';
import { field, MIN_PASSWORD_LENGTH, useFormStatus } from './useFormStatus';

export function SignupPage() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = afterLoginPath(params.get('next'), inDesktopApp);
  const { status, loading, start, fail, reset } = useFormStatus();
  const limit = useAttemptLimit('signup');
  const [mismatch, setMismatch] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [sentTo, setSentTo] = useState('');

  const resend = () =>
    supabase.auth.resend({
      type: 'signup',
      email: sentTo,
      options: { emailRedirectTo: emailRedirect(next) },
    });

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = field(form, 'password');
    if (password !== field(form, 'confirm')) {
      setMismatch(true);
      return;
    }
    setMismatch(false);
    if (limit.wait > 0) return;
    limit.count();
    start();
    const email = field(form, 'email').trim();
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { display_name: field(form, 'displayName').trim(), preferred_language: lang },
          emailRedirectTo: emailRedirect(next),
        },
      });
      if (error) throw error;
      // For an address that already has an account, Supabase answers "fine" and sends nothing.
      if (data.user && data.user.identities?.length === 0) {
        fail('auth.error.userExists');
        return;
      }
      // With email confirmation off we get a session immediately; otherwise ask them to check email.
      if (data.session) {
        markSignedIn();
        navigate(next, { replace: true });
      } else {
        awaitEmail(email);
        reset();
        setSentTo(email);
      }
    } catch (err) {
      fail(authErrorKey(err));
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">{t('auth.signup.title')}</h1>
        <p className="text-muted mt-1 text-sm">{t('auth.signup.subtitle')}</p>
      </div>

      {sentTo ? (
        <WaitingForEmail
          email={sentTo}
          password={password}
          onResend={resend}
          onBack={() => setSentTo('')}
        />
      ) : (
        <form onSubmit={onSubmit} className="cp-stagger flex flex-col gap-4">
          <TextField
            label={t('profile.displayName')}
            name="displayName"
            autoComplete="nickname"
            required
            maxLength={40}
            autoFocus
          />
          <TextField
            label={t('auth.email')}
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
          />
          <TextField
            label={t('auth.password')}
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            hint={t('auth.passwordHint', { min: MIN_PASSWORD_LENGTH })}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <StrengthMeter password={password} />
          <TextField
            label={t('auth.confirmPassword')}
            name="confirm"
            type="password"
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            value={confirm}
            onChange={(e) => {
              setConfirm(e.target.value);
              if (mismatch) setMismatch(false);
            }}
            error={mismatch ? t('auth.error.passwordMismatch') : undefined}
          />

          {status.kind === 'error' && <Alert tone="error">{t(status.key)}</Alert>}

          {limit.wait > 0 && (
            <Alert tone="error">{t('auth.error.locked', { seconds: limit.wait })}</Alert>
          )}

          <Button type="submit" loading={loading} disabled={limit.wait > 0}>
            {t('auth.signup.submit')}
          </Button>
        </form>
      )}

      <p className="text-muted text-center text-sm">
        {t('auth.signup.haveAccount')}{' '}
        <Link
          to={params.toString() ? `/login?${params}` : '/login'}
          className="text-accent font-semibold hover:underline"
        >
          {t('auth.login.link')}
        </Link>
      </p>
    </div>
  );
}
