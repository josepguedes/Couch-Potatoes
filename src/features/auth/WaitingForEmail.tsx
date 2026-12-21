import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/en';
import { supabase } from '@/lib/supabase';
import { authErrorKey } from './errors';
import { markSignedIn } from './sessionPolicy';

const CHECK_EVERY_MS = 15_000;
/** Stop asking on a timer after this; coming back to the window still checks. */
const CHECK_FOR_MS = 10 * 60 * 1000;
const MIN_GAP_MS = 5_000;

type Props = {
  email: string;
  /**
   * Given when confirming a new account: the link opens in the browser, so this window signs
   * itself in with it once the email is confirmed. Kept in memory only.
   */
  password?: string;
  onResend: () => Promise<{ error: unknown }>;
  onBack: () => void;
};

export function WaitingForEmail({ email, password, onResend, onBack }: Props) {
  const { t } = useI18n();
  const [resent, setResent] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const lastCheck = useRef(0);

  /** Returns why it couldn't get in; on success the guards move the page on. */
  const trySignIn = useCallback(async (): Promise<MessageKey | null> => {
    if (!password) return null;
    lastCheck.current = Date.now();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return authErrorKey(error);
    markSignedIn();
    return null;
  }, [email, password]);

  useEffect(() => {
    if (!password) return;
    const started = Date.now();
    lastCheck.current = started;
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastCheck.current >= MIN_GAP_MS) void trySignIn();
    };
    const timer = setInterval(() => {
      if (Date.now() - started < CHECK_FOR_MS) check();
    }, CHECK_EVERY_MS);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [password, trySignIn]);

  async function checkNow() {
    setChecking(true);
    setError(await trySignIn());
    setChecking(false);
  }

  async function resend() {
    setResent('sending');
    setError(null);
    const { error } = await onResend();
    if (error) setError(authErrorKey(error));
    setResent(error ? 'idle' : 'sent');
  }

  return (
    <div className="flex flex-col gap-4">
      <div role="status" className="flex flex-col items-center gap-3 py-2 text-center">
        <span className="text-accent">
          <Spinner className="size-8" />
        </span>
        <p className="text-lg font-semibold">{t('auth.link.title')}</p>
        <p className="text-muted text-sm">{t('auth.link.sentTo', { email })}</p>
      </div>
      {error && <Alert tone="error">{t(error)}</Alert>}
      {resent === 'sent' && <Alert tone="success">{t('auth.link.resent')}</Alert>}
      {password && (
        <Button loading={checking} onClick={() => void checkNow()}>
          {t('auth.link.confirmed')}
        </Button>
      )}
      <Button
        variant="secondary"
        loading={resent === 'sending'}
        disabled={resent === 'sent'}
        onClick={() => void resend()}
      >
        {t('auth.link.resend')}
      </Button>
      <button
        type="button"
        onClick={onBack}
        className="text-muted hover:text-text text-sm underline-offset-2 hover:underline"
      >
        {t('auth.code.otherEmail')}
      </button>
    </div>
  );
}
