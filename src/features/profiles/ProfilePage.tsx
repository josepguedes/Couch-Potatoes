import { useContext, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Avatar } from '@/components/Avatar';
import { RoleBadge } from '@/components/RoleBadge';
import { accessOf, type Access } from '@/features/access/access';
import { useRequestAccess } from '@/features/access/useRequestAccess';
import { isAdminRole } from '@/features/admin/permissions';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { PageLoader } from '@/components/ui/LogoLoader';
import { Spinner } from '@/components/ui/Spinner';
import { TextField } from '@/components/ui/TextField';
import { toast } from '@/components/toast/toast';
import { useUser } from '@/features/auth/auth-context';
import { authErrorKey } from '@/features/auth/errors';
import { ViewerContext } from '@/features/viewers/context';
import { field, MIN_PASSWORD_LENGTH, useFormStatus } from '@/features/auth/useFormStatus';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';
import type { AppRole, Language } from '@/lib/database.types';
import { useWebPlayer } from '@/features/access/useWebPlayer';
import { inDesktopApp } from '@/lib/desktop';
import { supabase } from '@/lib/supabase';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import {
  useAvatarRemove,
  useAvatarUpload,
  useChangeLanguage,
  useMyProfile,
  profileKeys,
  useUpdateProfile,
} from './hooks';
import { AvatarError } from './resizeAvatar';
import { AvatarChoices } from '@/features/viewers/AvatarChoices';
import { avatarFile, type AvatarId } from '@/features/viewers/avatars';
import { ViewerAvatar } from '@/features/viewers/ViewerAvatar';
import { PlaybackCard, StatsRow } from './ProfileExtras';

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-border bg-surface rounded-2xl border p-5 sm:p-6">
      <h2 className="mb-4 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function avatarErrorKey(err: unknown): MessageKey {
  if (err instanceof AvatarError) return `profile.avatar.error.${err.reason}`;
  if (err instanceof TypeError || isAuthRetryableFetchError(err)) return 'error.network';
  return 'error.generic';
}

/** Raw server message for unexpected failures, so problems can be reported. */
function errorDetail(err: unknown): string | null {
  if (err instanceof AvatarError) return null;
  return err instanceof Error ? err.message : String(err);
}

export function ProfilePage() {
  const webPlayer = useWebPlayer();
  const { t } = useI18n();
  const { data: profile, isPending, isError, refetch } = useMyProfile();

  if (isPending) {
    return <PageLoader />;
  }
  if (isError) {
    return (
      <div className="mx-auto flex max-w-md flex-col gap-3 py-12">
        <Alert tone="error">{t('error.generic')}</Alert>
        <Button variant="secondary" onClick={() => refetch()}>
          {t('common.retry')}
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-6 sm:gap-6 sm:py-10">
      <ProfileHero
        name={profile.display_name}
        url={profile.avatar_url}
        role={profile.role}
        since={profile.created_at}
      />
      <div className="grid items-start gap-5 sm:gap-6 lg:grid-cols-[1fr_21rem]">
        {/* The approval comes first on a phone, and sits on the side on a computer. */}
        <div className="flex flex-col gap-5 sm:gap-6 lg:sticky lg:top-24 lg:order-2">
          <ApprovalCard access={accessOf(profile)} />
          {isAdminRole(profile.role) && !inDesktopApp && (
            <Link
              to="/admin"
              className="border-accent/40 bg-accent/10 hover:bg-accent/15 flex items-center justify-between gap-3 rounded-2xl border p-4 transition-colors"
            >
              <span className="min-w-0">
                <span className="text-accent block font-semibold">{t('nav.admin')}</span>
                <span className="text-muted block truncate text-sm">{t('admin.subtitle')}</span>
              </span>
              <span aria-hidden className="text-accent text-2xl">
                →
              </span>
            </Link>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-5 sm:gap-6 lg:order-1">
          <AvatarCard name={profile.display_name} url={profile.avatar_url} />
          <DetailsCard
            key={profile.updated_at}
            displayName={profile.display_name}
            language={profile.preferred_language}
          />
          {webPlayer && (
            <>
              <StatsRow />
              <PlaybackCard />
              <FamilyCard />
            </>
          )}
          <PasswordCard />
          <SignOutCard />
        </div>
      </div>
    </div>
  );
}

/** Who you are, always visible: picture, name, role, e-mail and since when. */
function ProfileHero({
  name,
  url,
  role,
  since,
}: {
  name: string;
  url: string | null;
  role: AppRole;
  since: string;
}) {
  const user = useUser();
  const { t, lang } = useI18n();
  const date = new Intl.DateTimeFormat(lang === 'pt' ? 'pt-PT' : 'en-GB', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(since));
  return (
    <header className="border-border bg-surface relative overflow-hidden rounded-3xl border">
      <div
        aria-hidden
        className="from-accent/30 via-accent/10 h-24 bg-gradient-to-br to-transparent sm:h-32"
      />
      <div className="-mt-12 flex flex-col items-center gap-3 px-5 pb-6 text-center sm:-mt-14 sm:flex-row sm:items-end sm:gap-5 sm:px-8 sm:text-left">
        <Avatar name={name} url={url} size="lg" className="ring-surface shrink-0 ring-4" />
        <div className="min-w-0 sm:pb-1">
          <h1 className="flex flex-wrap items-center justify-center gap-2 text-2xl font-bold sm:justify-start sm:text-3xl">
            <span className="max-w-full truncate">{name}</span>
            <RoleBadge role={role} />
          </h1>
          <p className="text-muted mt-0.5 truncate text-sm">
            {user.email} · {t('profile.since', { date })}
          </p>
        </div>
      </div>
    </header>
  );
}

type Decision = 'none' | 'pending' | 'accepted' | 'rejected';

const DECISIONS: Record<Access, Decision> = {
  none: 'none',
  requested: 'pending',
  member: 'accepted',
  rejected: 'rejected',
  banned: 'rejected',
};

const DECISION_STYLE: Record<Decision, { pill: string; dot: string; ring: string }> = {
  none: {
    pill: 'border-border bg-surface-2 text-muted',
    dot: 'bg-accent',
    ring: 'border-border',
  },
  pending: {
    pill: 'border-orange-500/40 bg-orange-500/15 text-orange-300',
    dot: 'bg-orange-400',
    ring: 'border-orange-500/30',
  },
  accepted: {
    pill: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
    dot: 'bg-emerald-400',
    ring: 'border-emerald-500/30',
  },
  rejected: {
    pill: 'border-red-500/40 bg-red-500/15 text-red-300',
    dot: 'bg-red-400',
    ring: 'border-red-500/30',
  },
};

function ApprovalCard({ access }: { access: Access }) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [checking, setChecking] = useState(false);
  const request = useRequestAccess();
  const decision = DECISIONS[access];
  const asked = decision !== 'none';
  const style = DECISION_STYLE[decision];

  async function checkAgain() {
    setChecking(true);
    await queryClient.invalidateQueries({ queryKey: profileKeys.all });
    setChecking(false);
  }

  const steps: { key: MessageKey; state: 'done' | 'now' | 'todo' }[] = [
    { key: 'profile.approval.step.sent', state: asked ? 'done' : 'now' },
    {
      key: 'profile.approval.step.review',
      state: !asked ? 'todo' : decision === 'pending' ? 'now' : 'done',
    },
    {
      key: (asked && decision !== 'pending'
        ? `profile.approval.step.${decision}`
        : 'profile.approval.step.pending') as MessageKey,
      state: !asked || decision === 'pending' ? 'todo' : 'now',
    },
  ];

  return (
    <section
      aria-live="polite"
      className={`bg-surface rounded-2xl border p-5 sm:p-6 ${style.ring}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{t('profile.approval.title')}</h2>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style.pill}`}
        >
          <span className={`size-1.5 rounded-full ${style.dot}`} />
          {t(`profile.approval.${decision}`)}
        </span>
      </div>

      <ol className="mt-5 flex flex-col gap-0">
        {steps.map((step, i) => {
          const last = i === steps.length - 1;
          const filled = step.state !== 'todo';
          return (
            <li key={step.key} className="flex gap-3">
              <div className="flex flex-col items-center">
                <span
                  className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${
                    step.state === 'done'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : step.state === 'now'
                        ? `${style.dot} text-bg`
                        : 'bg-surface-2 text-muted'
                  }`}
                >
                  {step.state === 'done' ? '✓' : i + 1}
                </span>
                {!last && (
                  <span className={`my-1 w-px flex-1 ${filled ? 'bg-border' : 'bg-border/40'}`} />
                )}
              </div>
              <p
                className={`pb-4 text-sm leading-6 ${
                  step.state === 'todo' ? 'text-muted' : 'font-medium'
                }`}
              >
                {t(step.key)}
              </p>
            </li>
          );
        })}
      </ol>

      <p className="text-muted text-sm leading-relaxed">{t(`profile.approval.${decision}.body`)}</p>
      {decision === 'none' && (
        <>
          {request.isError && <Alert tone="error">{t('error.generic')}</Alert>}
          <Button
            loading={request.isPending}
            onClick={() => request.mutate()}
            className="mt-4 w-full"
          >
            {t('landing.hero.join')}
          </Button>
        </>
      )}
      {decision === 'pending' && (
        <Button variant="secondary" loading={checking} onClick={checkAgain} className="mt-4 w-full">
          {t('pending.check')}
        </Button>
      )}
    </section>
  );
}

function AvatarCard({ name, url }: { name: string; url: string | null }) {
  const { t } = useI18n();
  const upload = useAvatarUpload();
  const remove = useAvatarRemove();
  const error = upload.error ?? remove.error;

  function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ''; // allow picking the same file again
    if (!file) return;
    remove.reset();
    upload.mutate(file, { onError: (err) => console.error('[avatar] upload failed', err) });
  }

  /** A ready-made picture goes up like any photo. */
  const pickReady = async (id: AvatarId) => {
    remove.reset();
    try {
      upload.mutate(await avatarFile(id));
    } catch (err) {
      console.error('[avatar] ready-made picture failed', err);
      toast.error(t('toast.error'));
    }
  };

  const busy = upload.isPending || remove.isPending;

  return (
    <Card title={t('profile.avatar.title')}>
      <div className="flex flex-col items-center gap-5 sm:flex-row">
        <Avatar name={name} url={url} size="xl" />
        <div className="flex flex-1 flex-col items-center gap-3 sm:items-start">
          <p className="text-muted text-sm">{t('profile.avatar.hint')}</p>
          <div className="flex flex-wrap gap-2">
            {/* A <label> opens the picker natively (more reliable than input.click()). */}
            <label
              className={`border-border bg-surface text-text focus-within:outline-accent hover:border-accent inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition-colors focus-within:outline-3 focus-within:outline-offset-3 ${busy ? 'pointer-events-none opacity-60' : ''}`}
            >
              {upload.isPending && <Spinner className="size-4" />}
              {t('profile.avatar.change')}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={onFile}
                disabled={busy}
              />
            </label>
            {url && (
              <Button variant="ghost" loading={remove.isPending} onClick={() => remove.mutate()}>
                {t('profile.avatar.remove')}
              </Button>
            )}
          </div>
          {error && (
            <Alert tone="error">
              {t(avatarErrorKey(error))}
              {errorDetail(error) && (
                <span className="mt-1 block text-xs opacity-80">{errorDetail(error)}</span>
              )}
            </Alert>
          )}
        </div>
      </div>
      <p className="text-muted mt-6 mb-3 text-sm">{t('profile.avatar.ready')}</p>
      <AvatarChoices onPick={(id) => void pickReady(id)} disabled={busy} />
    </Card>
  );
}

function DetailsCard({ displayName, language }: { displayName: string; language: Language }) {
  const { t } = useI18n();
  const update = useUpdateProfile();
  const changeLanguage = useChangeLanguage();
  const [saved, setSaved] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = field(new FormData(event.currentTarget), 'displayName').trim();
    if (!name || name === displayName) return;
    setSaved(false);
    await update.mutateAsync({ display_name: name }).then(
      () => {
        setSaved(true);
        toast.success(t('toast.profileUpdated'));
      },
      () => toast.error(t('toast.error')),
    );
  }

  return (
    <Card title={t('profile.details')}>
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <TextField
          label={t('profile.displayName')}
          name="displayName"
          defaultValue={displayName}
          required
          maxLength={40}
          autoComplete="nickname"
          onChange={() => setSaved(false)}
        />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="language" className="text-sm font-medium">
            {t('lang.label')}
          </label>
          <select
            id="language"
            value={language}
            onChange={(e) => changeLanguage(e.target.value as Language)}
            className="border-border bg-surface text-text focus:border-accent min-h-11 rounded-lg border px-3 py-2 focus:outline-none"
          >
            <option value="en">{t('lang.en')}</option>
            <option value="pt">{t('lang.pt')}</option>
          </select>
        </div>
        {update.isError && <Alert tone="error">{t('error.generic')}</Alert>}
        {saved && <Alert tone="success">{t('profile.saved')}</Alert>}
        <Button type="submit" loading={update.isPending} className="self-start">
          {t('common.save')}
        </Button>
      </form>
    </Card>
  );
}

function PasswordCard() {
  const { t } = useI18n();
  const { status, loading, start, fail, done } = useFormStatus();
  const [mismatch, setMismatch] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    const password = field(form, 'password');
    if (password !== field(form, 'confirm')) {
      setMismatch(true);
      return;
    }
    setMismatch(false);
    start();
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return fail(authErrorKey(error));
    formEl.reset();
    done();
  }

  return (
    <Card title={t('profile.changePassword')}>
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        {/* Hidden username helps password managers associate the new password. */}
        <input type="email" autoComplete="username" className="hidden" readOnly tabIndex={-1} />
        <TextField
          label={t('auth.newPassword')}
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          hint={t('auth.passwordHint', { min: MIN_PASSWORD_LENGTH })}
        />
        <TextField
          label={t('auth.confirmPassword')}
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          error={mismatch ? t('auth.error.passwordMismatch') : undefined}
        />
        {status.kind === 'error' && <Alert tone="error">{t(status.key)}</Alert>}
        {status.kind === 'done' && <Alert tone="success">{t('auth.reset.success')}</Alert>}
        <Button type="submit" variant="secondary" loading={loading} className="self-start">
          {t('profile.changePassword')}
        </Button>
      </form>
    </Card>
  );
}

function SignOutCard() {
  const { t } = useI18n();
  const [loading, setLoading] = useState(false);

  async function signOut() {
    setLoading(true);
    await supabase.auth.signOut({ scope: 'local' });
    // AuthProvider clears the cache; RequireAuth redirects to /login.
  }

  return (
    <div className="flex justify-end">
      <Button variant="danger" loading={loading} onClick={signOut}>
        {t('auth.signOut')}
      </Button>
    </div>
  );
}

/** The profiles of this account only (up to 4, like "Who's watching?"). */
function FamilyCard() {
  const { t } = useI18n();
  const viewing = useContext(ViewerContext);

  return (
    <Card title={t('profile.family')}>
      {!viewing || viewing.loading ? (
        <Spinner className="text-accent size-6" />
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {viewing.viewers.map((v) => (
              <li key={v.id} className="flex items-center gap-3">
                <ViewerAvatar viewer={v} />
                <span className="truncate font-medium">{v.name}</span>
                {v.id === viewing.active?.id && (
                  <span className="bg-surface-2 text-muted ml-auto rounded-full px-2 py-0.5 text-xs">
                    {t('profile.you')}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <Button variant="secondary" className="mt-4" onClick={viewing.switchViewer}>
            {t('viewers.manage')}
          </Button>
        </>
      )}
    </Card>
  );
}
