import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { useAuth } from '@/features/auth/auth-context';
import { field, useFormStatus } from '@/features/auth/useFormStatus';
import { SUPPORT_TOPICS, sendSupportRequest } from '@/features/support/api';
import { useI18n } from '@/i18n/i18n';
import { env } from '@/lib/env';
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
  const [length, setLength] = useState(0);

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

  const legend = 'text-accent mb-4 text-xs font-bold tracking-[0.2em] uppercase';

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
          <div className="mx-auto grid max-w-5xl items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
            <form
              onSubmit={onSubmit}
              className="border-border bg-surface/60 flex min-w-0 flex-col gap-8 rounded-3xl border p-5 sm:p-8"
            >
              <fieldset className="min-w-0">
                <legend className={legend}>{t('support.form.who')}</legend>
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
              </fieldset>

              <fieldset className="min-w-0">
                <legend className={legend}>{t('support.form.topic')}</legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {SUPPORT_TOPICS.map((id) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={topic === id}
                      onClick={() => setTopic(id)}
                      className={`min-h-12 rounded-xl border px-3 text-sm font-semibold transition-colors last:max-sm:col-span-2 ${
                        topic === id
                          ? 'border-accent bg-accent/15 text-accent'
                          : 'border-border text-muted hover:border-accent/60 hover:text-text'
                      }`}
                    >
                      {t(`support.topic.${id}`)}
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset className="min-w-0">
                <legend className={legend}>
                  <label htmlFor="support-message">{t('support.form.message')}</label>
                </legend>
                <textarea
                  id="support-message"
                  name="message"
                  required
                  minLength={10}
                  maxLength={2000}
                  rows={7}
                  onChange={(e) => setLength(e.target.value.length)}
                  placeholder={t('support.form.placeholder')}
                  className="border-border bg-surface text-text placeholder:text-muted/70 focus:border-accent w-full rounded-xl border px-4 py-3 transition-[border-color,box-shadow] duration-200 focus:shadow-[0_0_0_4px_rgba(245,181,68,0.16)] focus:outline-none"
                />
                <p className="text-muted mt-1 text-right text-xs tabular-nums">{length}/2000</p>
              </fieldset>

              {/* Honeypot: hidden from people. */}
              <input
                name="website"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden
                className="absolute -left-[9999px] size-0 opacity-0"
              />

              {status.kind === 'error' && <Alert tone="error">{t(status.key)}</Alert>}

              <div className="flex flex-col gap-3 sm:flex-row-reverse sm:items-center sm:justify-between">
                <Button type="submit" loading={loading} className="sm:min-w-48">
                  {t('support.form.send')}
                </Button>
                <p className="text-muted text-center text-xs">{t('support.form.privacy')}</p>
              </div>
            </form>

            <aside className="flex flex-col gap-4">
              <div className="border-border bg-surface/60 rounded-2xl border p-5">
                <h2 className="font-bold">{t('support.side.email')}</h2>
                <a
                  href={`mailto:${env.contactEmail}`}
                  className="text-accent mt-2 block text-[13px] break-all hover:underline"
                >
                  {env.contactEmail}
                </a>
              </div>
              <div className="border-border bg-surface/60 rounded-2xl border p-5">
                <h2 className="font-bold">{t('support.side.faq')}</h2>
                <p className="text-muted mt-1 text-sm leading-relaxed">
                  {t('support.side.faqText')}
                </p>
                <Link to="/faq" className={`${secondaryBtn} mt-4 w-full`}>
                  {t(lk('nav.faq'))}
                </Link>
              </div>
            </aside>
          </div>
        )}
      </section>
    </>
  );
}
