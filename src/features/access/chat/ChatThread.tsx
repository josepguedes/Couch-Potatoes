import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/i18n';
import type { AccessMessage } from '@/lib/database.types';
import { MAX_MESSAGE } from './api';
import { markSeen, useSendAccessMessage } from './hooks';

/** The messages and the box to write one, seen from either side. */
export function ChatThread({
  userId,
  messages,
  iAmAdmin,
}: {
  userId: string;
  messages: AccessMessage[];
  iAmAdmin: boolean;
}) {
  const { t, lang } = useI18n();
  const [text, setText] = useState('');
  const send = useSendAccessMessage();
  const list = useRef<HTMLUListElement>(null);
  const last = messages.at(-1)?.id ?? 0;
  const time = new Intl.DateTimeFormat(lang === 'pt' ? 'pt-PT' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
    if (last) markSeen(userId, last);
  }, [userId, last]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body || send.isPending) return;
    send.mutate(
      {
        user_id: userId,
        from_admin: iAmAdmin,
        body,
        announce: iAmAdmin && !messages.some((m) => m.from_admin),
      },
      { onSuccess: () => setText('') },
    );
  }

  return (
    <div className="flex w-full flex-col gap-3 text-left">
      <ul
        ref={list}
        aria-live="polite"
        className="flex h-[50dvh] min-h-60 flex-col gap-2 overflow-y-auto"
      >
        {messages.length === 0 && (
          <li className="text-muted m-auto text-center text-sm">{t('chat.empty')}</li>
        )}
        {messages.map((m) => {
          const mine = m.from_admin === iAmAdmin;
          return (
            <li key={m.id} className={`max-w-[85%] ${mine ? 'self-end' : 'self-start'}`}>
              <p
                className={`rounded-2xl px-3.5 py-2 text-sm break-words whitespace-pre-wrap ${
                  mine ? 'bg-accent text-bg' : 'bg-text/10'
                }`}
              >
                {m.body}
              </p>
              <p className={`text-muted mt-0.5 text-[11px] ${mine ? 'text-right' : ''}`}>
                {time.format(new Date(m.created_at))}
              </p>
            </li>
          );
        })}
      </ul>
      {send.isError && <Alert tone="error">{t('chat.failed')}</Alert>}
      {send.data && !send.data.emailed && <Alert tone="error">{t('admin.emailFailed')}</Alert>}
      <form onSubmit={submit} className="flex gap-2">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={MAX_MESSAGE}
          placeholder={t('chat.placeholder')}
          aria-label={t('chat.placeholder')}
          className="border-border bg-bg focus:border-accent min-h-11 min-w-0 flex-1 rounded-full border px-4 text-sm focus:outline-none"
        />
        <Button type="submit" loading={send.isPending} disabled={!text.trim()}>
          {t('chat.send')}
        </Button>
      </form>
    </div>
  );
}
