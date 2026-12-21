import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { useI18n } from '@/i18n/i18n';
import { supabase } from '@/lib/supabase';
import { CodeForm } from './CodeForm';
import { awaitEmail, clearEmailWait, emailRedirect } from './emailLink';
import { authErrorKey } from './errors';
import { inDesktopApp } from '@/lib/desktop';
import { afterLoginPath } from './redirect';
import { markSignedIn } from './sessionPolicy';
import { useAttemptLimit } from './useAttemptLimit';
import { field, useFormStatus } from './useFormStatus';
import { WaitingForEmail } from './WaitingForEmail';

type Mode = 'password' | 'code';
/** `password` is set when the account still has to be confirmed. */
type Sent = { email: string; password?: string };

export function LoginPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = afterLoginPath(params.get('next'), inDesktopApp);
  const [mode, setMode] = useState<Mode>('password');
  const { status, loading, start, fail, reset } = useFormStatus();
  const limit = useAttemptLimit('login');
  const [sent, setSent] = useState<Sent | null>(null);

  const sendEmail = async ({ email, password }: Sent) => {
    const options = { emailRedirectTo: emailRedirect(next) };
    const result = password
      ? await supabase.auth.resend({ type: 'signup', email, options })
      : await supabase.auth.signInWithOtp({
          email,
          options: { ...options, shouldCreateUser: false },
        });
    if (!result.error) awaitEmail(email);
    return result;
  };

  /** Sends the email and moves to the waiting screen. */
  async function sendAndWait(target: Sent) {
    const { error } = await sendEmail(target);
    if (error) throw error;
    reset();
    setSent(target);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = field(form, 'email').trim();
    if (limit.wait > 0) return;
    start();
    const password = mode === 'password' ? field(form, 'password') : undefined;
    try {
      if (password === undefined) {
        await sendAndWait({ email });
        return;
      }
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      // Right password, address never confirmed: send the link again and wait for it.
      if (error?.code === 'email_not_confirmed') {
        await sendAndWait({ email, password });
        return;
      }
      if (error) throw error;
      limit.reset();
      clearEmailWait();
      markSignedIn();
      navigate(next, { replace: true });
    } catch (err) {
      limit.count();
      fail(authErrorKey(err));
    }
  }

  const emailTab = inDesktopApp ? 'auth.login.withCode' : 'auth.login.withLink';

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
            {t(m === 'password' ? 'auth.login.withPassword' : emailTab)}
          </button>
        ))}
      </div>

      {sent ? (
        // A link opens in the browser and can't sign the desktop app in without a password.
        inDesktopApp && !sent.password ? (
          <CodeForm
            email={sent.email}
            next={next}
            onResend={() => sendEmail(sent)}
            onBack={() => setSent(null)}
          />
        ) : (
          <WaitingForEmail
            email={sent.email}
            password={sent.password}
            onResend={() => sendEmail(sent)}
            onBack={() => setSent(null)}
          />
        )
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
            {t(
              mode === 'password'
                ? 'auth.login.submit'
                : inDesktopApp
                  ? 'auth.login.sendCode'
                  : 'auth.login.sendLink',
            )}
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
