import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { Avatar } from '@/components/Avatar';
import { RoleBadge } from '@/components/RoleBadge';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { useUser } from '@/features/auth/auth-context';
import { useMyProfile } from '@/features/profiles/hooks';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';
import type { AdminUser, AppRole } from '@/lib/database.types';
import { useAdminStats, useAdminUsers, useRemoveUser, useSetRole } from './hooks';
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

const STAT_KEYS: { key: keyof import('@/lib/database.types').AdminStats; label: MessageKey }[] = [
  { key: 'members', label: 'admin.stats.members' },
  { key: 'pending', label: 'admin.stats.pending' },
  { key: 'watchlist', label: 'admin.stats.watchlist' },
  { key: 'watched', label: 'admin.stats.watched' },
  { key: 'recommendations', label: 'admin.stats.recommendations' },
];

function Stats() {
  const { t } = useI18n();
  const { data } = useAdminStats();
  return (
    <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {STAT_KEYS.map(({ key, label }) => (
        <div key={key} className="border-border bg-surface rounded-xl border p-4">
          <div
            className={`text-3xl font-bold tabular-nums ${
              key === 'pending' && data?.pending ? 'text-orange-300' : ''
            }`}
          >
            {data ? data[key] : '–'}
          </div>
          <div className="text-muted mt-1 text-sm">{t(label)}</div>
        </div>
      ))}
    </section>
  );
}

type Mutations = {
  setRole: ReturnType<typeof useSetRole>;
  remove: ReturnType<typeof useRemoveUser>;
};

function Users({ setRole, remove }: Mutations) {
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
  const approved = users.filter((u) => u.role !== 'pending');

  return (
    <>
      <section>
        <h2 className="mb-3 text-xl font-semibold">
          {t('admin.pending.title')}{' '}
          <span className="text-muted text-base font-normal">({pending.length})</span>
        </h2>
        {pending.length === 0 ? (
          <p className="border-border text-muted rounded-xl border border-dashed p-6 text-center">
            {t('admin.pending.empty')}
          </p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {pending.map((u) => (
              <PendingCard key={u.id} user={u} setRole={setRole} remove={remove} />
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-xl font-semibold">
          {t('admin.members.title')}{' '}
          <span className="text-muted text-base font-normal">({approved.length})</span>
        </h2>
        <ul className="divide-border border-border bg-surface divide-y overflow-hidden rounded-xl border">
          {approved.map((u) => (
            <MemberRow key={u.id} user={u} setRole={setRole} remove={remove} />
          ))}
        </ul>
      </section>
    </>
  );
}

function confirmRemove(t: ReturnType<typeof useI18n>['t'], name: string) {
  return window.confirm(t('admin.confirmRemove', { name }));
}

function PendingCard({ user, setRole, remove }: { user: AdminUser } & Mutations) {
  const { t } = useI18n();
  const date = useDate();
  const busy =
    (setRole.isPending && setRole.variables?.id === user.id) ||
    (remove.isPending && remove.variables === user.id);

  return (
    <li className="bg-surface flex flex-col gap-4 rounded-xl border border-orange-500/30 p-4">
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
          onClick={() => setRole.mutate({ id: user.id, role: 'member' })}
        >
          {t('admin.approve')}
        </Button>
        <Button
          variant="danger"
          className="flex-1"
          disabled={busy}
          onClick={() => confirmRemove(t, user.display_name) && remove.mutate(user.id)}
        >
          {t('admin.reject')}
        </Button>
      </div>
    </li>
  );
}

function MemberRow({ user, setRole, remove }: { user: AdminUser } & Mutations) {
  const { t } = useI18n();
  const date = useDate();
  const me = useUser();
  const { data: myProfile } = useMyProfile();
  const callerRole: AppRole = myProfile?.role ?? 'member';
  const isMe = user.id === me.id;
  const roles = isMe ? [] : assignableRoles(callerRole, user.role);
  const removable = !isMe && canRemove(callerRole, user.role);
  const busy =
    (setRole.isPending && setRole.variables?.id === user.id) ||
    (remove.isPending && remove.variables === user.id);

  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar name={user.display_name} url={user.avatar_url} />
        <div className="min-w-0">
          <p className="flex items-center gap-2 truncate font-semibold">
            {user.display_name}
            {isMe && <span className="text-muted text-xs font-normal">({t('profile.you')})</span>}
          </p>
          <p className="text-muted truncate text-sm">{user.email}</p>
          <p className="text-muted text-xs">
            {t('admin.joined', { date: date(user.created_at) })} ·{' '}
            {t('admin.lastSeen', { date: date(user.last_sign_in_at) })}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:justify-end">
        {roles.length > 0 ? (
          <select
            aria-label={t('admin.role')}
            value={user.role}
            disabled={busy}
            onChange={(e) => setRole.mutate({ id: user.id, role: e.target.value as AppRole })}
            className="border-border bg-bg focus:border-accent min-h-10 rounded-lg border px-2 text-sm focus:outline-none"
          >
            {[user.role, ...roles.filter((r) => r !== user.role)].map((r) => (
              <option key={r} value={r}>
                {t(`role.${r}`)}
              </option>
            ))}
          </select>
        ) : (
          <RoleBadge role={user.role} />
        )}
        {removable && (
          <Button
            variant="danger"
            disabled={busy}
            onClick={() => confirmRemove(t, user.display_name) && remove.mutate(user.id)}
          >
            {t('admin.remove')}
          </Button>
        )}
        {busy && <Spinner className="text-accent size-4" />}
      </div>
    </li>
  );
}
