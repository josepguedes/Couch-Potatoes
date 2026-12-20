import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { useMemo, useState } from 'react';
import { Avatar } from '@/components/Avatar';
import { RoleBadge } from '@/components/RoleBadge';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { useUser } from '@/features/auth/auth-context';
import { useMyProfile } from '@/features/profiles/hooks';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';
import type { AdminStats, AdminUser, AppRole } from '@/lib/database.types';
import { useAdminStats, useAdminUsers, useRemoveUser, useSetRole } from './hooks';
import { assignableRoles, canRemove } from './permissions';

const WEEK = 7 * 24 * 3600 * 1000;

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
};

const isBusy = (m: Mutations, id: string) =>
  (m.setRole.isPending && m.setRole.variables?.id === id) ||
  (m.remove.isPending && m.remove.variables === id);

export function AdminPage() {
  const { t } = useI18n();
  const setRole = useSetRole();
  const remove = useRemoveUser();
  const mutationError = setRole.error ?? remove.error;

  return (
    <div className="flex flex-col gap-8">
      <Stats />
      {mutationError && (
        <Alert tone="error">
          {t('error.generic')}{' '}
          <span className="text-xs opacity-80">{errorText(mutationError)}</span>
        </Alert>
      )}
      <Users setRole={setRole} remove={remove} />
    </div>
  );
}

const STAT_CARDS: {
  key: keyof AdminStats;
  label: MessageKey;
  icon: string;
  tone?: string;
}[] = [
  { key: 'members', label: 'admin.stats.members', icon: '👥' },
  { key: 'pending', label: 'admin.stats.pending', icon: '⏳', tone: 'text-orange-300' },
  { key: 'banned', label: 'admin.stats.banned', icon: '🚫', tone: 'text-red-300' },
  { key: 'watchlist', label: 'admin.stats.watchlist', icon: '🔖' },
  { key: 'watched', label: 'admin.stats.watched', icon: '✅' },
  { key: 'recommendations', label: 'admin.stats.recommendations', icon: '💌' },
];

function Stats() {
  const { t } = useI18n();
  const { data } = useAdminStats();
  return (
    <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      {STAT_CARDS.map(({ key, label, icon, tone }) => {
        const value = data?.[key];
        const hot = !!tone && !!value;
        return (
          <div
            key={key}
            className="border-border from-surface to-surface/40 relative overflow-hidden rounded-2xl border bg-gradient-to-br p-4"
          >
            <span aria-hidden className="absolute top-3 right-3 text-lg opacity-70">
              {icon}
            </span>
            <div className={`text-3xl font-bold tabular-nums ${hot ? tone : ''}`}>
              {value ?? '–'}
            </div>
            <div className="text-muted mt-1 text-xs">{t(label)}</div>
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

  const pending = users.filter((u) => u.role === 'pending');
  const others = users.filter((u) => u.role !== 'pending');

  const approveAll = () => {
    for (const u of pending) m.setRole.mutate({ id: u.id, role: 'member' });
  };

  return (
    <>
      <section>
        <SectionHead
          title={t('admin.queue.title')}
          sub={t('admin.queue.sub')}
          count={pending.length}
        >
          {pending.length > 1 && (
            <Button variant="secondary" onClick={approveAll}>
              ✓ {t('admin.approveAll')}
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
              <PendingCard key={u.id} user={u} {...m} />
            ))}
          </ul>
        )}
      </section>

      <MembersTable users={others} {...m} />
    </>
  );
}

function confirmText(t: ReturnType<typeof useI18n>['t'], key: MessageKey, name: string) {
  return window.confirm(t(key, { name }));
}

function PendingCard({ user, ...m }: { user: AdminUser } & Mutations) {
  const { t } = useI18n();
  const date = useDate();
  const busy = isBusy(m, user.id);

  return (
    <li className="from-surface to-surface/40 flex flex-col gap-4 rounded-2xl border border-orange-500/30 bg-gradient-to-br p-4">
      <div className="flex items-center gap-3">
        <Avatar name={user.display_name} url={user.avatar_url} />
        <div className="min-w-0">
          <p className="truncate font-semibold">{user.display_name}</p>
          <p className="text-muted truncate text-sm">{user.email}</p>
          <p className="text-muted text-xs">
            {t('admin.signedUp', { date: date(user.created_at) })}
            {!user.email_confirmed && <> · {t('admin.emailNotConfirmed')}</>}
          </p>
        </div>
      </div>
      <div className="flex gap-2">
        <Button
          className="flex-1"
          disabled={busy}
          onClick={() => m.setRole.mutate({ id: user.id, role: 'member' })}
        >
          ✓ {t('admin.approve')}
        </Button>
        <Button
          variant="danger"
          className="flex-1"
          disabled={busy}
          onClick={() =>
            confirmText(t, 'admin.confirmRemove', user.display_name) && m.remove.mutate(user.id)
          }
        >
          {t('admin.reject')}
        </Button>
      </div>
    </li>
  );
}

const FILTERS = ['all', 'admin', 'member', 'banned'] as const;
type Filter = (typeof FILTERS)[number];

function MembersTable({ users, ...m }: { users: AdminUser[] } & Mutations) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [now] = useState(() => Date.now());

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      if (filter === 'admin' && u.role !== 'admin' && u.role !== 'owner') return false;
      if (filter !== 'all' && filter !== 'admin' && u.role !== filter) return false;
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
          className="border-border bg-surface focus:border-accent min-h-11 flex-1 rounded-xl border px-4 text-sm focus:outline-none"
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
                  : 'border-border text-muted hover:text-text'
              }`}
            >
              {f === 'all' ? t('admin.filter.all') : t(`role.${f}`)}
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="border-border text-muted rounded-2xl border border-dashed p-6 text-center">
          {t('admin.noResults')}
        </p>
      ) : (
        <ul className="divide-border border-border bg-surface divide-y overflow-hidden rounded-2xl border">
          {shown.map((u) => (
            <MemberRow key={u.id} user={u} now={now} {...m} />
          ))}
        </ul>
      )}
    </section>
  );
}

function MemberRow({ user, now, ...m }: { user: AdminUser; now: number } & Mutations) {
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
  const canBan = roles.includes('banned') && !banned;
  const active = !!user.last_sign_in_at && now - new Date(user.last_sign_in_at).getTime() < WEEK;

  return (
    <li
      className={`flex flex-col gap-3 p-4 lg:flex-row lg:items-center ${banned ? 'bg-red-500/5' : ''}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className={`relative ${banned ? 'opacity-50 grayscale' : ''}`}>
          <Avatar name={user.display_name} url={user.avatar_url} />
          {active && (
            <span
              title={t('admin.activeNow')}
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
        {roles.length > 0 && !banned ? (
          <select
            aria-label={t('admin.role')}
            value={user.role}
            disabled={busy}
            onChange={(e) => m.setRole.mutate({ id: user.id, role: e.target.value as AppRole })}
            className="border-border bg-bg focus:border-accent min-h-10 rounded-lg border px-2 text-sm focus:outline-none"
          >
            {[user.role, ...roles.filter((r) => r !== user.role && r !== 'banned')].map((r) => (
              <option key={r} value={r}>
                {t(`role.${r}`)}
              </option>
            ))}
          </select>
        ) : (
          <RoleBadge role={user.role} />
        )}
        {banned && roles.length > 0 && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => m.setRole.mutate({ id: user.id, role: 'member' })}
          >
            {t('admin.unban')}
          </Button>
        )}
        {canBan && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() =>
              confirmText(t, 'admin.confirmBan', user.display_name) &&
              m.setRole.mutate({ id: user.id, role: 'banned' })
            }
          >
            🚫 {t('admin.ban')}
          </Button>
        )}
        {removable && (
          <Button
            variant="danger"
            disabled={busy}
            onClick={() =>
              confirmText(t, 'admin.confirmRemove', user.display_name) && m.remove.mutate(user.id)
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
