import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { SuccessMark } from '@/components/ui/SuccessMark';
import { TextField } from '@/components/ui/TextField';
import { useI18n } from '@/i18n/i18n';
import { supabase } from '@/lib/supabase';
import { authErrorKey } from './errors';
import { safeNext } from './redirect';
import { markSignedIn } from './sessionPolicy';
import { field, useFormStatus } from './useFormStatus';

type Mode = 'password' | 'magic';

export function LoginPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const [mode, setMode] = useState<Mode>('password');
  const { status, loading, start, fail, done, reset } = useFormStatus();

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = field(form, 'email').trim();
    start();
    try {
      if (mode === 'password') {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password: field(form, 'password'),
        });
        if (error) throw error;
        markSignedIn(form.get('remember') === 'on');
        navigate(next, { replace: true });
      } else {
        const { error } = await supabase.auth.signInWithOtp({
          email,
          options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}${next}` },
        });
        if (error) throw error;
        done();
      }
    } catch (err) {
      fail(authErrorKey(err));
    }
  }

  const switchMode = (m: Mode) => {
    setMode(m);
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
            mode === 'magic' ? 'translate-x-full' : ''
          }`}
        />
        {(['password', 'magic'] as const).map((m) => (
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
            {t(m === 'password' ? 'auth.login.withPassword' : 'auth.login.withMagicLink')}
          </button>
        ))}
      </div>

      {status.kind === 'done' ? (
        <SuccessMark title={t('auth.done')}>{t('auth.login.magicLinkSent')}</SuccessMark>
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

          {mode === 'password' && (
            <label className="text-muted flex cursor-pointer items-center gap-2 text-sm select-none">
              <input
                type="checkbox"
                name="remember"
                defaultChecked
                className="accent-accent size-4 cursor-pointer"
              />
              {t('auth.login.remember')}
            </label>
          )}

          {status.kind === 'error' && <Alert tone="error">{t(status.key)}</Alert>}

          <Button type="submit" loading={loading}>
            {t(mode === 'password' ? 'auth.login.submit' : 'auth.login.sendLink')}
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
