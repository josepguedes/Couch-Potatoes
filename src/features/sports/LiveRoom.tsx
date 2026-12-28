import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useContext, useEffect, useRef, useState, type FormEvent } from 'react';
import { Avatar } from '@/components/Avatar';
import { isAdminRole } from '@/features/admin/permissions';
import { Icon } from '@/features/player/icons';
import { useMyProfile } from '@/features/profiles/hooks';
import { ViewerContext } from '@/features/viewers/context';
import { AvatarArt } from '@/features/viewers/ViewerAvatar';
import { useI18n } from '@/i18n/i18n';
import { supabase } from '@/lib/supabase';
import { MAX_TEXT, useRoom, type Message } from './room';

/** How long someone can be silenced for, in minutes. */
const TIMES = [
  [1, '1 min'],
  [5, '5 min'],
  [15, '15 min'],
  [60, '1 h'],
  [360, '6 h'],
  [1440, '24 h'],
] as const;

const BLOCKED = ['sports', 'chat-blocked'];

/** Beside the video: who else is watching and what they say. */
export function LiveRoom({ room, hidden }: { room: string; hidden?: boolean }) {
  const { t, lang } = useI18n();
  const { data: profile } = useMyProfile();
  const viewer = useContext(ViewerContext)?.active;
  const { count, messages, send, block } = useRoom(room, profile?.id);
  const moderator = isAdminRole(profile?.role);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  /** The message whose author is being silenced. */
  const [picked, setPicked] = useState<string | null>(null);
  const [showBlocked, setShowBlocked] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const queries = useQueryClient();

  const blocked = useQuery({
    queryKey: BLOCKED,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('chat_blocked_list');
      if (error) throw error;
      return data;
    },
    enabled: moderator,
  });
  const refresh = () => void queries.invalidateQueries({ queryKey: BLOCKED });
  const silence = useMutation({
    mutationFn: async ({ user, minutes }: { user: string; minutes: number | null }) => {
      const { error } = await supabase.rpc('chat_block', { target: user, minutes, room });
      if (error) throw error;
    },
    onSuccess: () => {
      setPicked(null);
      refresh();
    },
  });
  const restore = useMutation({
    mutationFn: async (user: string) => {
      const { error } = await supabase.rpc('chat_unblock', { target: user, room });
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  // The newest is in sight.
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [messages]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const said = text;
    if (!said.trim() || sending) return;
    setSending(true);
    if (await send(said, viewer?.id)) setText('');
    setSending(false);
  };

  /** The owner silences anyone else; an admin, not another of the team. */
  const mayBlock = (m: Message) =>
    moderator &&
    m.user !== profile?.id &&
    m.role !== 'owner' &&
    (profile?.role === 'owner' || m.role !== 'admin');

  const time = (until: string) =>
    new Date(until).toLocaleString(lang, {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  const off = block
    ? block.until
      ? t('sports.mutedUntil', { time: time(block.until) })
      : t('sports.bannedChat')
    : null;

  return (
    <aside
      // Put away on a wide window only: under the video there is room for it.
      className={`bg-text/[0.06] flex h-96 shrink-0 flex-col overflow-hidden rounded-3xl lg:h-auto lg:w-[22rem] ${hidden ? 'lg:hidden' : ''}`}
    >
      <header className="flex items-center gap-3 border-b border-white/10 p-4">
        <h3 className="font-semibold">{t('sports.chat')}</h3>
        {count !== null && (
          <p role="status" className="flex items-center gap-2 text-sm text-white/70">
            <span aria-hidden className="size-2 rounded-full bg-red-500" />
            {t('sports.watching', { n: count })}
          </p>
        )}
        {moderator && Boolean(blocked.data?.length) && (
          <button
            type="button"
            onClick={() => setShowBlocked((s) => !s)}
            aria-expanded={showBlocked}
            className="ml-auto rounded-full bg-white/10 px-3 py-1 text-xs font-semibold hover:bg-white/20"
          >
            {t('sports.blocked', { n: blocked.data!.length })}
          </button>
        )}
      </header>
      {showBlocked && Boolean(blocked.data?.length) && (
        <ul className="max-h-40 shrink-0 overflow-y-auto border-b border-white/10 px-4 py-2">
          {blocked.data!.map((b) => (
            <li key={b.user_id} className="flex items-center gap-2 py-1 text-sm">
              <span className="min-w-0 flex-1 truncate">
                <span className="font-semibold">{b.name}</span>
                <span className="text-muted ml-2 text-xs">
                  {b.until ? time(b.until) : t('sports.banned')}
                </span>
              </span>
              <button
                type="button"
                disabled={restore.isPending}
                onClick={() => restore.mutate(b.user_id)}
                className="text-accent text-xs font-semibold hover:underline disabled:opacity-40"
              >
                {t('sports.unmute')}
              </button>
            </li>
          ))}
        </ul>
      )}
      <ul
        ref={list}
        aria-live="polite"
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4"
      >
        {messages.length === 0 && (
          <li className="text-muted m-auto flex flex-col items-center gap-3 text-center text-sm">
            <span className="bg-text/[0.07] grid size-14 place-items-center rounded-full">
              <Icon name="chat" className="size-7" />
            </span>
            {t('sports.noMessages')}
          </li>
        )}
        {messages.map((m) => (
          <li key={m.id} className="group text-sm">
            <div className="flex items-start gap-2.5">
              {m.avatar ? (
                <AvatarArt id={m.avatar} className="size-8" />
              ) : (
                <Avatar name={m.name} url={m.photo} size="sm" />
              )}
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5">
                  <span className={`truncate font-semibold ${m.role ? 'text-text' : 'text-muted'}`}>
                    {m.name}
                  </span>
                  {m.role && (
                    <span
                      className={`shrink-0 rounded-full px-1.5 text-[0.65rem] leading-4 font-bold uppercase ${
                        m.role === 'owner' ? 'bg-accent text-bg' : 'bg-sky-500/20 text-sky-300'
                      }`}
                    >
                      {t(`role.${m.role}`)}
                    </span>
                  )}
                </p>
                <p className="break-words">{m.text}</p>
              </div>
              {mayBlock(m) && (
                <button
                  type="button"
                  onClick={() => setPicked((p) => (p === m.id ? null : m.id))}
                  aria-expanded={picked === m.id}
                  aria-label={t('sports.moderate', { name: m.name })}
                  title={t('sports.moderate', { name: m.name })}
                  className="text-muted hover:text-text shrink-0 rounded-full px-2 leading-6 font-bold hover:bg-white/10 focus-visible:opacity-100 aria-expanded:opacity-100 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100"
                >
                  ⋯
                </button>
              )}
            </div>
            {picked === m.id && mayBlock(m) && (
              <div className="bg-text/[0.07] mt-2 ml-10 flex flex-col gap-2 rounded-2xl p-2.5">
                <p className="text-muted text-xs font-semibold">{t('sports.mute')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {TIMES.map(([minutes, label]) => (
                    <button
                      key={minutes}
                      type="button"
                      disabled={silence.isPending}
                      onClick={() => silence.mutate({ user: m.user, minutes })}
                      className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold hover:bg-white/20 disabled:opacity-40"
                    >
                      {label}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={silence.isPending}
                    onClick={() => silence.mutate({ user: m.user, minutes: null })}
                    className="rounded-full bg-red-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-red-500 disabled:opacity-40"
                  >
                    {t('sports.ban')}
                  </button>
                </div>
                {silence.isError && (
                  <p role="alert" className="text-xs text-red-400">
                    {t('error.generic')}
                  </p>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      <form
        onSubmit={(e) => void submit(e)}
        className="bg-text/[0.07] focus-within:bg-text/10 m-3 flex items-center gap-2 rounded-full p-1 transition-colors"
      >
        <input
          value={off ? '' : text}
          onChange={(e) => setText(e.target.value)}
          disabled={Boolean(off)}
          maxLength={MAX_TEXT}
          placeholder={off ?? t('sports.say')}
          aria-label={off ?? t('sports.say')}
          className="h-10 min-w-0 flex-1 bg-transparent px-4 text-sm"
        />
        <button
          type="submit"
          disabled={Boolean(off) || sending || !text.trim() || count === null}
          aria-label={t('sports.send')}
          title={t('sports.send')}
          className="bg-accent text-bg hover:bg-accent-strong grid size-10 shrink-0 place-items-center rounded-full transition-[background-color,color,scale] active:scale-90 disabled:bg-white/10 disabled:text-white/40"
        >
          <Icon name="send" className="size-5" />
        </button>
      </form>
    </aside>
  );
}
