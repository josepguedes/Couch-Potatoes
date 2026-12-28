import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { toast } from '@/components/toast/toast';
import { BANNED_IPS, banUserIps, fetchBannedIps, unbanIp } from '@/features/security/api';
import { BlockedIps } from '@/features/security/BlockedIps';
import { Avatar } from '@/components/Avatar';
import { RoleBadge } from '@/components/RoleBadge';
import { Alert } from '@/components/ui/Alert';
import { askFirst } from '@/components/confirm/confirm';
import { Button } from '@/components/ui/Button';
import { Dropdown } from '@/components/ui/Dropdown';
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
import type { AccessMessage, AdminStats, AdminUser, AppRole, BannedIp } from '@/lib/database.types';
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
    <div className="flex flex-col gap-6">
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

const TABS = ['requests', 'members', 'banned', 'ips'] as const;
type Tab = (typeof TABS)[number];

const FILTERS = ['all', 'admin', 'member', 'rejected'] as const;
type Filter = (typeof FILTERS)[number];

const PER_PAGE = 20;

function Users(m: Mutations) {
  const { t } = useI18n();
  const { data: users, isPending, isError, refetch } = useAdminUsers();
  const chats = useAccessChats();
  const isOwner = useMyProfile().data?.role === 'owner';
  const ips = useQuery({ queryKey: BANNED_IPS, queryFn: fetchBannedIps, enabled: isOwner });
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(0);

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
  const banned = users.filter((u) => accessOf(u) === 'banned');
  // Who you are talking to comes first, so an answer isn't lost down the list.
  const members = users
    .filter((u) => !['requested', 'banned'].includes(accessOf(u)))
    .sort((a, b) => Number(chatOf(b.id).length > 0) - Number(chatOf(a.id).length > 0));

  const tabs = TABS.filter((tab) => tab !== 'ips' || isOwner);
  const asked = params.get('tab') as Tab | null;
  // With nothing said, the requests come first only when there are some.
  const tab = asked && tabs.includes(asked) ? asked : pending.length ? 'requests' : 'members';
  const count: Record<Tab, number | undefined> = {
    requests: pending.length,
    members: members.length,
    banned: banned.length,
    ips: ips.data?.length,
  };
  const open = (next: Tab) => {
    setParams({ tab: next }, { replace: true });
    setQuery('');
    setPage(0);
  };

  const q = query.trim().toLowerCase();
  const list = { requests: pending, members, banned, ips: [] }[tab].filter((u) => {
    if (tab === 'members') {
      if (filter === 'admin' && u.role !== 'admin' && u.role !== 'owner') return false;
      if (filter === 'member' && u.role !== 'member') return false;
      if (filter === 'rejected' && accessOf(u) !== 'rejected') return false;
    }
    return !q || u.display_name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
  });
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  const at = Math.min(page, pages - 1);
  const shown = list.slice(at * PER_PAGE, (at + 1) * PER_PAGE);

  return (
    <>
      <OnlineNow users={users} />
      <section className="flex flex-col gap-3">
        <div role="tablist" className="border-border flex gap-1 overflow-x-auto border-b">
          {tabs.map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => open(id)}
              className={`-mb-px flex min-h-11 items-center gap-2 border-b-2 px-4 text-sm font-semibold whitespace-nowrap transition-colors ${
                tab === id
                  ? 'border-accent text-text'
                  : 'text-muted hover:text-text border-transparent'
              }`}
            >
              {t(`admin.tab.${id}`)}
              {count[id] !== undefined && (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${
                    id === 'requests' && count[id] ? 'bg-accent text-bg' : 'bg-text/10'
                  }`}
                >
                  {count[id]}
                </span>
              )}
            </button>
          ))}
        </div>
        <p className="text-muted text-sm">{t(`admin.tab.${tab}.sub`)}</p>

        {tab === 'ips' ? (
          <BlockedIps />
        ) : (
          <>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(0);
                }}
                placeholder={t('admin.search')}
                aria-label={t('admin.search')}
                className="border-border bg-surface focus:border-accent app:bg-text/[0.07] app:border-transparent app:focus:border-accent app:rounded-full app:px-5 min-h-11 flex-1 rounded-xl border px-4 text-sm focus:outline-none"
              />
              {tab === 'members' && (
                <div className="flex flex-wrap gap-1.5" role="group">
                  {FILTERS.map((f) => (
                    <button
                      key={f}
                      type="button"
                      aria-pressed={filter === f}
                      onClick={() => {
                        setFilter(f);
                        setPage(0);
                      }}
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
              )}
              {tab === 'requests' && pending.length > 1 && (
                <Button
                  variant="secondary"
                  onClick={() =>
                    pending.forEach((u) => m.decide.mutate({ id: u.id, action: 'accept' }))
                  }
                >
                  {t('admin.approveAll')}
                </Button>
              )}
            </div>

            {shown.length === 0 ? (
              <p className="border-border text-muted rounded-2xl border border-dashed p-6 text-center">
                {t(
                  q || (tab === 'members' && filter !== 'all')
                    ? 'admin.noResults'
                    : tab === 'requests'
                      ? 'admin.pending.empty'
                      : tab === 'banned'
                        ? 'admin.banned.empty'
                        : 'admin.noResults',
                )}
              </p>
            ) : tab === 'requests' ? (
              <ul className="grid gap-3 md:grid-cols-2">
                {shown.map((u) => (
                  <PendingCard key={u.id} user={u} messages={chatOf(u.id)} {...m} />
                ))}
              </ul>
            ) : (
              <MemberList users={shown} chatOf={chatOf} ips={ips.data ?? []} {...m} />
            )}

            {pages > 1 && (
              <nav className="flex items-center justify-between gap-3 text-sm">
                <Button variant="secondary" disabled={at === 0} onClick={() => setPage(at - 1)}>
                  ← {t('admin.page.prev')}
                </Button>
                <span className="text-muted tabular-nums">
                  {t('admin.page.range', {
                    from: at * PER_PAGE + 1,
                    to: at * PER_PAGE + shown.length,
                    total: list.length,
                  })}
                </span>
                <Button
                  variant="secondary"
                  disabled={at >= pages - 1}
                  onClick={() => setPage(at + 1)}
                >
                  {t('admin.page.next')} →
                </Button>
              </nav>
            )}
          </>
        )}
      </section>
    </>
  );
}

function MemberList({
  users,
  chatOf,
  ips,
  ...m
}: {
  users: AdminUser[];
  chatOf: (id: string) => AccessMessage[];
  ips: BannedIp[];
} & Mutations) {
  const online = useOnline();
  return (
    <ul className="cp-panel divide-border app:divide-text/8 divide-y">
      {users.map((u) => (
        <MemberRow
          key={u.id}
          user={u}
          online={!!online?.[u.id]}
          messages={chatOf(u.id)}
          // Addresses blocked from this account carry its name.
          blocked={ips.filter((row) => row.note === u.display_name).map((row) => row.ip)}
          {...m}
        />
      ))}
    </ul>
  );
}

function MemberRow({
  user,
  online,
  messages,
  blocked,
  ...m
}: { user: AdminUser; online: boolean; messages: AccessMessage[]; blocked: string[] } & Mutations) {
  const { t } = useI18n();
  const date = useDate();
  const me = useUser();
  const queryClient = useQueryClient();
  const { data: myProfile } = useMyProfile();
  const callerRole: AppRole = myProfile?.role ?? 'member';
  const isMe = user.id === me.id;
  const roles = isMe ? [] : assignableRoles(callerRole, user.role);
  const removable = !isMe && canRemove(callerRole, user.role);
  const banned = user.role === 'banned';
  const access = accessOf(user);
  // No access yet: accepting goes through the button, so the person gets the email.
  const outside = access !== 'member';
  const canAccept = outside && !banned && roles.length > 0;
  const canUnban = banned && roles.includes('pending');
  const refreshIps = () => queryClient.invalidateQueries({ queryKey: BANNED_IPS });
  const banAddresses = useMutation({
    mutationFn: banUserIps,
    onSuccess: (count) => {
      toast.success(t('security.blocked', { count }));
      void refreshIps();
    },
    onError: () => toast.error(t('error.generic')),
  });
  const unblock = useMutation({
    mutationFn: (list: string[]) => Promise.all(list.map(unbanIp)),
    onSuccess: refreshIps,
    onError: () => toast.error(t('error.generic')),
  });
  const busy = isBusy(m, user.id) || banAddresses.isPending || unblock.isPending;

  const ask = (text: string, button: string, then: () => void) =>
    void askFirst(text, button).then((ok) => ok && then());
  const actions = [
    ...(removable && !banned ? [{ id: 'ban', label: t('admin.ban') }] : []),
    ...(callerRole === 'owner' && !isMe ? [{ id: 'ip', label: t('security.blockIp') }] : []),
    ...(removable ? [{ id: 'remove', label: t('admin.remove') }] : []),
  ];
  const act = (id: string) => {
    const name = user.display_name;
    if (id === 'ban')
      ask(t('admin.confirmBan', { name }), t('admin.ban'), () =>
        m.decide.mutate({ id: user.id, action: 'ban' }),
      );
    else if (id === 'ip')
      ask(t('security.confirm', { name }), t('security.blockIp'), () =>
        banAddresses.mutate(user.id),
      );
    else ask(t('admin.confirmRemove', { name }), t('admin.remove'), () => m.remove.mutate(user.id));
  };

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
          <p className="flex items-center gap-2 font-semibold">
            <span className="truncate">{user.display_name}</span>
            {isMe && <span className="text-muted text-xs font-normal">({t('profile.you')})</span>}
            {(outside || user.role !== 'member') && <RoleBadge role={user.role} />}
          </p>
          <p className="text-muted truncate text-sm">{user.email}</p>
          <p className="text-muted text-xs">
            {t('admin.joined', { date: date(user.created_at) })} ·{' '}
            {t('admin.lastSeen', {
              date: user.last_sign_in_at ? date(user.last_sign_in_at) : t('admin.never'),
            })}
            {(access === 'none' || access === 'rejected') && <> · {t(`admin.access.${access}`)}</>}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 lg:justify-end">
        {busy && <Spinner className="text-accent size-4" />}
        {roles.length > 0 && !outside && (
          <select
            aria-label={t('admin.role')}
            value={user.role}
            disabled={busy}
            onChange={(e) => m.setRole.mutate({ id: user.id, role: e.target.value as AppRole })}
            className="border-border bg-bg focus:border-accent app:bg-surface-2 app:border-transparent h-10 rounded-full border px-3 text-sm focus:outline-none"
          >
            {[user.role, ...roles.filter((r) => r !== user.role && r !== 'banned')].map((r) => (
              <option key={r} value={r}>
                {t(`role.${r}`)}
              </option>
            ))}
          </select>
        )}
        {canAccept && (
          <Button
            disabled={busy}
            onClick={() => m.decide.mutate({ id: user.id, action: 'accept' })}
          >
            {t('admin.accept')}
          </Button>
        )}
        {canUnban && (
          <Button
            disabled={busy}
            onClick={() =>
              ask(t('admin.confirmUnban', { name: user.display_name }), t('admin.unban'), () =>
                m.setRole.mutate({ id: user.id, role: 'pending' }),
              )
            }
          >
            {t('admin.unban')}
          </Button>
        )}
        {callerRole === 'owner' && !isMe && blocked.length > 0 && (
          <Button variant="secondary" disabled={busy} onClick={() => unblock.mutate(blocked)}>
            {t('admin.unblockIp', { count: blocked.length })}
          </Button>
        )}
        {callerRole === 'owner' && !isMe && !banned && (
          <AdminChatButton userId={user.id} messages={messages} />
        )}
        {actions.length > 0 && (
          <Dropdown label={t('admin.actions')} value="" options={actions} onPick={act} />
        )}
      </div>
    </li>
  );
}
