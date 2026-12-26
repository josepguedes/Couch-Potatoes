import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { useAuth } from '@/features/auth/auth-context';
import { authErrorKey } from '@/features/auth/errors';
import { useAttemptLimit } from '@/features/auth/useAttemptLimit';
import { field, useFormStatus } from '@/features/auth/useFormStatus';
import { useI18n } from '@/i18n/i18n';
import { linkTv, showCode } from './link';
import { readCode } from './protocol';

/** Opened by the QR code on a television: signs that television in (see link.ts). */
export function TvLinkPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [params] = useSearchParams();
  const scanned = readCode(params.get('c') ?? '');
  const [typed, setTyped] = useState('');
  const code = scanned ?? readCode(typed);
  const { status, loading, start, fail } = useFormStatus();
  const limit = useAttemptLimit('login');
  const [done, setDone] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (!code || limit.wait > 0) return;
    start();
    try {
      const result = await linkTv(code, field(form, 'email').trim(), field(form, 'password'));
      if (result === 'done') {
        limit.reset();
        setDone(true);
      } else fail(result === 'notFound' ? 'tvlink.notFound' : 'tvlink.failed');
    } catch (err) {
      limit.count();
      fail(authErrorKey(err));
    }
  }

  if (done)
    return (
      <div className="flex flex-col gap-4 text-center">
        <h1 className="text-2xl font-bold">{t('tvlink.done')}</h1>
        <p className="text-muted">{t('tvlink.doneHint')}</p>
      </div>
    );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">{t('tvlink.title')}</h1>
        <p className="text-muted mt-1 text-sm">{t('tvlink.subtitle')}</p>
      </div>
      <form onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-4">
        {scanned ? (
          <p className="bg-surface-2 rounded-xl py-3 text-center text-2xl font-bold tracking-[0.15em]">
            {showCode(scanned)}
          </p>
        ) : (
          <TextField
            label={t('cast.code')}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="ABCD-2345"
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={12}
            required
          />
        )}
        <TextField
          key={user?.email}
          label={t('auth.email')}
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={user?.email}
          required
        />
        <TextField
          label={t('auth.password')}
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
        {limit.wait > 0 ? (
          <Alert tone="error">{t('auth.error.locked', { seconds: limit.wait })}</Alert>
        ) : (
          status.kind === 'error' && <Alert tone="error">{t(status.key)}</Alert>
        )}
        <Button type="submit" loading={loading} disabled={!code || limit.wait > 0}>
          {t('tvlink.submit')}
        </Button>
        <p className="text-muted text-xs leading-relaxed">{t('tvlink.warning')}</p>
      </form>
    </div>
  );
}
