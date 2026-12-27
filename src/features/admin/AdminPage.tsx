import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from '@/components/toast/toast';
import { banUserIps } from '@/features/security/api';
import { Avatar } from '@/components/Avatar';
import { RoleBadge } from '@/components/RoleBadge';
import { Alert } from '@/components/ui/Alert';
import { askFirst } from '@/components/confirm/confirm';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { accessOf } from '@/features/access/access';
import { AdminChatButton } from '@/features/access/chat/AdminChatButton';
import { useAccessChats } from '@/features/access/chat/hooks';
import { useUser } from '@/features/auth/auth-context';
import { useOnline } from '@/features/online/live';
import { OnlineNow } from '@/features/online/OnlineNow';
import { useMyProfile } from '@/features/profiles/hooks';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';
import type { AccessMessage, AdminStats, AdminUser, AppRole } from '@/lib/database.types';
import { useAdminStats, useAdminUsers, useDecide, useRemoveUser, useSetRole } from './hooks';
import { assignableRoles, canRemove } from './permissions';

function useDate() {
  const { lang } = useI18n();
  const fmt = new Intl.DateTimeFormat(lang === 'pt' ? 'pt-PT' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return (iso: string | null) => (iso ? fmt.format(new Date(iso)) : '—');
}

function errorText(err: unknown): string {
  if (isAuthRetryableFetchError(err) || err instanceof TypeError) return 'network';
  return err instanceof Error ? err.message : String(err);
}

type Mutations = {
  setRole: ReturnType<typeof useSetRole>;
  remove: ReturnType<typeof useRemoveUser>;
  decide: ReturnType<typeof useDecide>;
};

const isBusy = (m: Mutations, id: string) =>
  (m.setRole.isPending && m.setRole.variables?.id === id) ||
  (m.remove.isPending && m.remove.variables === id) ||
  (m.decide.isPending && m.decide.variables?.id === id);

export function AdminPage() {
  const { t } = useI18n();
  const setRole = useSetRole();
  const remove = useRemoveUser();
  const decide = useDecide();
  const mutationError = setRole.error ?? remove.error ?? decide.error;

  return (
    <div className="flex flex-col gap-8">
      <Stats />
      {mutationError && (
        <Alert tone="error">
          {t('error.generic')}{' '}
          <span className="text-xs opacity-80">{errorText(mutationError)}</span>
        </Alert>
      )}
      {decide.data && !decide.data.emailed && <Alert tone="error">{t('admin.emailFailed')}</Alert>}
      <Users setRole={setRole} remove={remove} decide={decide} />
    </div>
  );
}

const STAT_CARDS: {
  key: keyof AdminStats;
  label: MessageKey;
  tone?: string;
}[] = [
  { key: 'members', label: 'admin.stats.members' },
  { key: 'pending', label: 'admin.stats.pending', tone: 'text-orange-300' },
  { key: 'banned', label: 'admin.stats.banned', tone: 'text-red-300' },
  { key: 'watchlist', label: 'admin.stats.watchlist' },
  { key: 'watched', label: 'admin.stats.watched' },
  { key: 'recommendations', label: 'admin.stats.recommendations' },
];

function Stats() {
  const { t } = useI18n();
  const { data } = useAdminStats();
  return (
    <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
      {STAT_CARDS.map(({ key, label, tone }) => {
        const value = data?.[key];
        const hot = !!tone && !!value;
        return (
          <div key={key} className="cp-panel px-5 py-4">
            <div className={`text-2xl font-bold tabular-nums ${hot ? tone : ''}`}>
              {value ?? '–'}
            </div>
            <div className="text-muted mt-0.5 text-xs">{t(label)}</div>
          </div>
        );
      })}
    </section>
  );
}

function SectionHead({
  title,
  sub,
  count,
  children,
}: {
  title: string;
  sub: string;
  count: number;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-xl font-bold">
          {title} <span className="text-muted text-base font-normal">({count})</span>
        </h2>
        <p className="text-muted text-sm">{sub}</p>
      </div>
      {children}
    </div>
  );
}

function Users(m: Mutations) {
  const { t } = useI18n();
  const { data: users, isPending, isError, refetch } = useAdminUsers();
  const chats = useAccessChats();

  if (isPending) return <Spinner className="text-accent size-8" />;
  if (isError) {
    return (
      <div className="flex flex-col items-start gap-3">
        <Alert tone="error">{t('error.generic')}</Alert>
        <Button variant="secondary" onClick={() => refetch()}>
          {t('common.retry')}
        </Button>
      </div>
    );
  }

  const chatOf = (id: string) => chats.filter((c) => c.user_id === id);
  const pending = users.filter((u) => accessOf(u) === 'requested');
  // Who you are talking to comes first, so an answer isn't lost down the list.
  const others = users
    .filter((u) => accessOf(u) !== 'requested')
    .sort((a, b) => Number(chatOf(b.id).length > 0) - Number(chatOf(a.id).length > 0));

  const approveAll = () => {
    for (const u of pending) m.decide.mutate({ id: u.id, action: 'accept' });
  };

  return (
    <>
      <OnlineNow users={users} />
      <section>
        <SectionHead
          title={t('admin.queue.title')}
          sub={t('admin.queue.sub')}
          count={pending.length}
        >
          {pending.length > 1 && (
            <Button variant="secondary" onClick={approveAll}>
              {t('admin.approveAll')}
            </Button>
          )}
        </SectionHead>
        {pending.length === 0 ? (
          <p className="border-border text-muted rounded-2xl border border-dashed p-6 text-center">
            {t('admin.pending.empty')}
          </p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {pending.map((u) => (
              <PendingCard key={u.id} user={u} messages={chatOf(u.id)} {...m} />
            ))}
          </ul>
        )}
      </section>

      <MembersTable users={others} chatOf={chatOf} {...m} />
    </>
  );
}

function PendingCard({
  user,
  messages,
  ...m
}: { user: AdminUser; messages: AccessMessage[] } & Mutations) {
  const { t } = useI18n();
  const date = useDate();
  const busy = isBusy(m, user.id);
  const isOwner = useMyProfile().data?.role === 'owner';

  return (
    <li className="cp-panel flex flex-col gap-4 border-orange-400/35 p-5">
      <div className="flex items-center gap-3">
        <Avatar name={user.display_name} url={user.avatar_url} />
        <div className="min-w-0">
          <p className="truncate font-semibold">{user.display_name}</p>
          <p className="text-muted truncate text-sm">{user.email}</p>
          <p className="text-muted text-xs">
            {t('admin.signedUp', { date: date(user.access_requested_at) })}
            {!user.email_confirmed && <> · {t('admin.emailNotConfirmed')}</>}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {isOwner && <AdminChatButton userId={user.id} messages={messages} />}
        <Button
          className="flex-1"
          disabled={busy}
          onClick={() => m.decide.mutate({ id: user.id, action: 'accept' })}
        >
          {t('admin.accept')}
        </Button>
        <Button
          variant="secondary"
          className="flex-1"
          disabled={busy}
          onClick={() =>
            void askFirst(
              t('admin.confirmReject', { name: user.display_name }),
              t('admin.reject'),
            ).then((ok) => ok && m.decide.mutate({ id: user.id, action: 'reject' }))
          }
        >
          {t('admin.reject')}
        </Button>
      </div>
    </li>
  );
}

const FILTERS = ['all', 'admin', 'member', 'rejected'] as const;
type Filter = (typeof FILTERS)[number];

function MembersTable({
  users,
  chatOf,
  ...m
}: { users: AdminUser[]; chatOf: (id: string) => AccessMessage[] } & Mutations) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const online = useOnline();

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      if (filter === 'admin' && u.role !== 'admin' && u.role !== 'owner') return false;
      if (filter === 'member' && u.role !== 'member') return false;
      if (filter === 'rejected' && !['rejected', 'banned'].includes(accessOf(u))) return false;
      return !q || u.display_name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    });
  }, [users, query, filter]);

  return (
    <section>
      <SectionHead
        title={t('admin.members.title')}
        sub={t('admin.members.sub')}
        count={users.length}
      />
      <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('admin.search')}
          aria-label={t('admin.search')}
          className="border-border bg-surface focus:border-accent app:bg-text/[0.07] app:border-transparent app:focus:border-accent app:rounded-full app:px-5 min-h-11 flex-1 rounded-xl border px-4 text-sm focus:outline-none"
        />
        <div className="flex flex-wrap gap-1.5" role="group">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={`min-h-11 rounded-full border px-4 text-sm font-medium transition-colors ${
                filter === f
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-border app:border-transparent app:bg-text/[0.07] text-muted hover:text-text'
              }`}
            >
              {f === 'all'
                ? t('admin.filter.all')
                : f === 'rejected'
                  ? t('profile.approval.rejected')
                  : t(`role.${f}`)}
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="border-border text-muted rounded-2xl border border-dashed p-6 text-center">
          {t('admin.noResults')}
        </p>
      ) : (
        <ul className="cp-panel divide-border app:divide-text/8 divide-y overflow-hidden">
          {shown.map((u) => (
            <MemberRow
              key={u.id}
              user={u}
              online={!!online?.[u.id]}
              messages={chatOf(u.id)}
              {...m}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function MemberRow({
  user,
  online,
  messages,
  ...m
}: { user: AdminUser; online: boolean; messages: AccessMessage[] } & Mutations) {
  const { t } = useI18n();
  const date = useDate();
  const me = useUser();
  const { data: myProfile } = useMyProfile();
  const callerRole: AppRole = myProfile?.role ?? 'member';
  const isMe = user.id === me.id;
  const roles = isMe ? [] : assignableRoles(callerRole, user.role);
  const removable = !isMe && canRemove(callerRole, user.role);
  const busy = isBusy(m, user.id);
  const banned = user.role === 'banned';
  const access = accessOf(user);
  // No access yet: accepting goes through the button, so the person gets the email.
  const outside = access !== 'member';
  const canAccept = outside && roles.length > 0;
  // Banning deletes the account, so it follows the rules for removing one.
  const canBan = removable && !banned;
  const banAddresses = useMutation({
    mutationFn: banUserIps,
    onSuccess: (count) => toast.success(t('security.blocked', { count })),
    onError: () => toast.error(t('error.generic')),
  });

  return (
    <li
      className={`flex flex-col gap-3 p-4 lg:flex-row lg:items-center ${banned ? 'bg-red-500/5' : ''}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className={`relative ${banned ? 'opacity-50 grayscale' : ''}`}>
          <Avatar name={user.display_name} url={user.avatar_url} />
          {online && (
            <span
              title={t('admin.online.title')}
              className="bg-bg absolute right-0 bottom-0 grid size-3.5 place-items-center rounded-full"
            >
              <span className="size-2.5 rounded-full bg-emerald-400" />
            </span>
          )}
        </div>
        <div className="min-w-0">
          <p className="flex items-center gap-2 truncate font-semibold">
            {user.display_name}
            {isMe && <span className="text-muted text-xs font-normal">({t('profile.you')})</span>}
          </p>
          <p className="text-muted truncate text-sm">{user.email}</p>
          <p className="text-muted text-xs">
            {t('admin.joined', { date: date(user.created_at) })} ·{' '}
            {t('admin.lastSeen', {
              date: user.last_sign_in_at ? date(user.last_sign_in_at) : t('admin.never'),
            })}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 lg:justify-end">
        {roles.length > 0 && !outside ? (
          <select
            aria-label={t('admin.role')}
            value={user.role}
            disabled={busy}
            onChange={(e) => m.setRole.mutate({ id: user.id, role: e.target.value as AppRole })}
            className="border-border bg-bg focus:border-accent app:min-h-11 app:rounded-full app:px-4 app:bg-surface-2 app:border-transparent min-h-10 rounded-lg border px-2 text-sm focus:outline-none"
          >
            {[user.role, ...roles.filter((r) => r !== user.role && r !== 'banned')].map((r) => (
              <option key={r} value={r}>
                {t(`role.${r}`)}
              </option>
            ))}
          </select>
        ) : (
          <>
            <RoleBadge role={user.role} />
            {(access === 'none' || access === 'rejected') && (
              <span className="text-muted text-xs">{t(`admin.access.${access}`)}</span>
            )}
          </>
        )}
        {callerRole === 'owner' && !isMe && !banned && (
          <AdminChatButton userId={user.id} messages={messages} />
        )}
        {canAccept && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => m.decide.mutate({ id: user.id, action: 'accept' })}
          >
            {t('admin.accept')}
          </Button>
        )}
        {canBan && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() =>
              void askFirst(
                t('admin.confirmBan', { name: user.display_name }),
                t('admin.ban'),
              ).then((ok) => ok && m.decide.mutate({ id: user.id, action: 'ban' }))
            }
          >
            {t('admin.ban')}
          </Button>
        )}
        {callerRole === 'owner' && !isMe && (
          <Button
            variant="secondary"
            disabled={banAddresses.isPending}
            onClick={() =>
              void askFirst(
                t('security.confirm', { name: user.display_name }),
                t('security.blockIp'),
              ).then((ok) => ok && banAddresses.mutate(user.id))
            }
          >
            {t('security.blockIp')}
          </Button>
        )}
        {removable && (
          <Button
            variant="danger"
            disabled={busy}
            onClick={() =>
              void askFirst(
                t('admin.confirmRemove', { name: user.display_name }),
                t('admin.remove'),
              ).then((ok) => ok && m.remove.mutate(user.id))
            }
          >
            {t('admin.remove')}
          </Button>
        )}
        {busy && <Spinner className="text-accent size-4" />}
      </div>
    </li>
  );
}
