import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { useI18n } from '@/i18n/i18n';
import { supabase } from '@/lib/supabase';
import { CodeForm } from './CodeForm';
import { authErrorKey } from './errors';
import { inDesktopApp } from '@/lib/desktop';
import { afterLoginPath } from './redirect';
import { markSignedIn } from './sessionPolicy';
import { useAttemptLimit } from './useAttemptLimit';
import { field, useFormStatus } from './useFormStatus';

type Mode = 'password' | 'code';
/** Which email the code came from, so "send again" repeats the same one. */
type Sent = { email: string; kind: 'signin' | 'signup' };

export function LoginPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = afterLoginPath(params.get('next'), inDesktopApp);
  const [mode, setMode] = useState<Mode>('password');
  const { status, loading, start, fail, reset } = useFormStatus();
  const limit = useAttemptLimit('login');
  const [sent, setSent] = useState<Sent | null>(null);

  const sendCode = ({ email, kind }: Sent) =>
    kind === 'signup'
      ? supabase.auth.resend({ type: 'signup', email })
      : supabase.auth.signInWithOtp({
          email,
          options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}${next}` },
        });

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = field(form, 'email').trim();
    if (limit.wait > 0) return;
    start();
    try {
      if (mode === 'password') {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password: field(form, 'password'),
        });
        if (error) throw error;
        limit.reset();
        markSignedIn();
        navigate(next, { replace: true });
      } else {
        const { error } = await sendCode({ email, kind: 'signin' });
        if (error) throw error;
        reset();
        setSent({ email, kind: 'signin' });
      }
    } catch (err) {
      const key = authErrorKey(err);
      // Right password, address never confirmed: send a fresh code and ask for it here.
      if (key === 'auth.error.emailNotConfirmed') {
        const { error } = await sendCode({ email, kind: 'signup' });
        if (error) return fail(authErrorKey(error));
        reset();
        setSent({ email, kind: 'signup' });
        return;
      }
      limit.count();
      fail(key);
    }
  }

  const switchMode = (m: Mode) => {
    setMode(m);
    setSent(null);
    reset();
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">{t('auth.login.title')}</h1>
        <p className="text-muted mt-1 text-sm">{t('auth.login.subtitle')}</p>
      </div>

      <div role="tablist" className="bg-bg relative grid grid-cols-2 gap-1 rounded-lg p-1">
        <span
          aria-hidden
          className={`bg-surface-2 absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-md shadow transition-transform duration-300 ease-out ${
            mode === 'code' ? 'translate-x-full' : ''
          }`}
        />
        {(['password', 'code'] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => switchMode(m)}
            className={`relative min-h-10 rounded-md text-sm font-medium transition-colors ${
              mode === m ? 'text-text' : 'text-muted hover:text-text'
            }`}
          >
            {t(m === 'password' ? 'auth.login.withPassword' : 'auth.login.withCode')}
          </button>
        ))}
      </div>

      {sent ? (
        <CodeForm
          email={sent.email}
          next={next}
          onResend={() => sendCode(sent)}
          onBack={() => setSent(null)}
        />
      ) : (
        <form onSubmit={onSubmit} className="cp-stagger flex flex-col gap-4" noValidate={false}>
          <TextField
            label={t('auth.email')}
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            autoFocus
          />
          {mode === 'password' && (
            <TextField
              label={t('auth.password')}
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          )}

          {status.kind === 'error' && <Alert tone="error">{t(status.key)}</Alert>}

          {limit.wait > 0 && (
            <Alert tone="error">{t('auth.error.locked', { seconds: limit.wait })}</Alert>
          )}

          <Button type="submit" loading={loading} disabled={limit.wait > 0}>
            {t(mode === 'password' ? 'auth.login.submit' : 'auth.login.sendCode')}
          </Button>

          {mode === 'password' && (
            <Link
              to="/forgot-password"
              className="text-muted hover:text-text text-center text-sm underline-offset-2 hover:underline"
            >
              {t('auth.login.forgot')}
            </Link>
          )}
        </form>
      )}

      <p className="text-muted text-center text-sm">
        {t('auth.login.noAccount')}{' '}
        <Link
          to={params.toString() ? `/signup?${params}` : '/signup'}
          className="text-accent font-semibold hover:underline"
        >
          {t('auth.signup.link')}
        </Link>
      </p>
    </div>
  );
}
