import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { useAuth } from '@/features/auth/auth-context';
import { field, useFormStatus } from '@/features/auth/useFormStatus';
import { SUPPORT_TOPICS, sendSupportRequest } from '@/features/support/api';
import { useI18n } from '@/i18n/i18n';
import type { SupportTopic } from '@/lib/database.types';
import { lk, secondaryBtn, wrap } from './shared';
import { PageHeader } from './ui';

const LAST_KEY = 'cp.support.last';
const WAIT_MS = 60_000;

/** The Support page is one form: say what is wrong and the owner answers by email. */
export function SupportPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { status, loading, start, fail, done } = useFormStatus();
  const [topic, setTopic] = useState<SupportTopic>('account');

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    // A hidden field people never see: only a bot fills it in. Pretend it worked.
    if (field(form, 'website')) return done();
    try {
      const last = Number(localStorage.getItem(LAST_KEY) ?? 0);
      if (Date.now() - last < WAIT_MS) return fail('support.form.wait');
    } catch {
      // storage blocked: no throttle
    }
    start();
    try {
      await sendSupportRequest({
        name: field(form, 'name').trim(),
        email: field(form, 'email').trim(),
        topic,
        message: field(form, 'message').trim(),
      });
      try {
        localStorage.setItem(LAST_KEY, String(Date.now()));
      } catch {
        // ignore
      }
      done();
    } catch {
      fail('support.form.error');
    }
  }

  return (
    <>
      <PageHeader title={lk('support.title')} sub={lk('support.form.sub')} />
      <section className={`${wrap} pb-20`}>
        {status.kind === 'done' ? (
          <div className="mx-auto max-w-xl text-center">
            <h2 className="text-2xl font-bold">{t('support.form.sentTitle')}</h2>
            <p className="text-muted mt-3 leading-relaxed">{t('support.form.sentText')}</p>
            <Link to="/faq" className={`${secondaryBtn} mt-8`}>
              {t(lk('nav.faq'))}
            </Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mx-auto flex max-w-xl flex-col gap-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField
                label={t('support.form.name')}
                name="name"
                autoComplete="name"
                required
                maxLength={80}
              />
              <TextField
                label={t('support.form.email')}
                name="email"
                type="email"
                autoComplete="email"
                defaultValue={user?.email ?? ''}
                required
                maxLength={200}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-text text-sm font-medium">{t('support.form.topic')}</span>
              <div className="flex flex-wrap gap-2">
                {SUPPORT_TOPICS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={topic === id}
                    onClick={() => setTopic(id)}
                    className={`min-h-10 rounded-full border px-4 text-sm font-medium transition-colors ${
                      topic === id
                        ? 'border-accent bg-accent/15 text-accent'
                        : 'border-border text-muted hover:border-accent/60 hover:text-text'
                    }`}
                  >
                    {t(`support.topic.${id}`)}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="support-message" className="text-text text-sm font-medium">
                {t('support.form.message')}
              </label>
              <textarea
                id="support-message"
                name="message"
                required
                minLength={10}
                maxLength={2000}
                rows={7}
                placeholder={t('support.form.placeholder')}
                className="border-border bg-surface text-text placeholder:text-muted/70 focus:border-accent w-full rounded-lg border px-3 py-2 transition-[border-color,box-shadow] duration-200 focus:shadow-[0_0_0_4px_rgba(245,181,68,0.16)] focus:outline-none"
              />
            </div>

            {/* Honeypot: hidden from people. */}
            <input
              name="website"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden
              className="absolute -left-[9999px] size-0 opacity-0"
            />

            {status.kind === 'error' && <Alert tone="error">{t(status.key)}</Alert>}

            <Button type="submit" loading={loading}>
              {t('support.form.send')}
            </Button>
            <p className="text-muted text-center text-xs">{t('support.form.privacy')}</p>
          </form>
        )}
      </section>
    </>
  );
}
