import { useContext, useEffect, useRef, useState, type FormEvent } from 'react';
import { useMyProfile } from '@/features/profiles/hooks';
import { ViewerContext } from '@/features/viewers/context';
import { useI18n } from '@/i18n/i18n';
import { MAX_TEXT, useRoom } from './room';

/** Beside the video: who else is watching and what they say. */
export function LiveRoom({ room }: { room: string }) {
  const { t } = useI18n();
  const { data: profile } = useMyProfile();
  const viewer = useContext(ViewerContext)?.active;
  const { count, messages, send } = useRoom(room, profile?.id);
  const [text, setText] = useState('');
  const list = useRef<HTMLUListElement>(null);
  const name = viewer?.name ?? profile?.display_name ?? '';

  // The newest is in sight.
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [messages]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (send(name, text)) setText('');
  };

  return (
    <aside className="bg-text/[0.06] flex h-96 shrink-0 flex-col overflow-hidden rounded-3xl lg:h-auto lg:w-96">
      <header className="flex items-center justify-between gap-3 border-b border-white/10 p-4">
        <h3 className="font-semibold">{t('sports.chat')}</h3>
        {count !== null && (
          <p role="status" className="flex items-center gap-2 text-sm text-white/70">
            <span aria-hidden className="size-2 rounded-full bg-red-500" />
            {t('sports.watching', { n: count })}
          </p>
        )}
      </header>
      <ul
        ref={list}
        aria-live="polite"
        className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-4"
      >
        {messages.length === 0 && <li className="text-muted text-sm">{t('sports.noMessages')}</li>}
        {messages.map((m) => (
          <li key={m.id} className="flex items-start gap-2.5 text-sm">
            <span
              aria-hidden
              className="bg-accent/20 text-accent grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold uppercase"
            >
              {m.name.slice(0, 1)}
            </span>
            <p className="min-w-0 pt-1 break-words">
              <span className="text-muted mr-2 font-semibold">{m.name}</span>
              {m.text}
            </p>
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="flex gap-2 border-t border-white/10 p-3">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={MAX_TEXT}
          placeholder={t('sports.say')}
          aria-label={t('sports.say')}
          className="bg-text/[0.07] focus:bg-text/10 h-10 min-w-0 flex-1 rounded-full px-4 text-sm transition-colors"
        />
        <button
          type="submit"
          disabled={!text.trim() || count === null}
          className="bg-accent text-bg hover:bg-accent-strong h-10 rounded-full px-5 text-sm font-bold transition-[background-color,scale] active:scale-95 disabled:opacity-40"
        >
          {t('sports.send')}
        </button>
      </form>
    </aside>
  );
}
