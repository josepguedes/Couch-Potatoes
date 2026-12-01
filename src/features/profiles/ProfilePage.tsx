import {
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Avatar } from '@/components/Avatar';
import { RoleBadge } from '@/components/RoleBadge';
import { isAdminRole } from '@/features/admin/permissions';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { PageLoader } from '@/components/ui/LogoLoader';
import { Spinner } from '@/components/ui/Spinner';
import { TextField } from '@/components/ui/TextField';
import { toast } from '@/components/toast/toast';
import { useUser } from '@/features/auth/auth-context';
import { authErrorKey } from '@/features/auth/errors';
import { field, MIN_PASSWORD_LENGTH, useFormStatus } from '@/features/auth/useFormStatus';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';
import type { AppRole, Language } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import {
  useAvatarRemove,
  useAvatarUpload,
  useChangeLanguage,
  useFamily,
  useMyProfile,
  useUpdateProfile,
} from './hooks';
import { AvatarError } from './resizeAvatar';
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
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <ProfileHeader name={profile.display_name} url={profile.avatar_url} role={profile.role} />
      <ProfileSections
        panels={{
          overview: (
            <div className="flex flex-col gap-6">
              {isAdminRole(profile.role) && (
                <Link
                  to="/admin"
                  className="border-accent/40 bg-accent/10 hover:bg-accent/15 flex items-center justify-between rounded-2xl border p-5"
                >
                  <span>
                    <span className="text-accent block font-semibold">{t('nav.admin')}</span>
                    <span className="text-muted text-sm">{t('admin.subtitle')}</span>
                  </span>
                  <span aria-hidden className="text-accent text-2xl">
                    →
                  </span>
                </Link>
              )}
              <StatsRow />
              <FamilyCard />
            </div>
          ),
          profile: (
            <div className="flex flex-col gap-6">
              <AvatarCard
                name={profile.display_name}
                url={profile.avatar_url}
                role={profile.role}
              />
              <DetailsCard
                key={profile.updated_at}
                displayName={profile.display_name}
                language={profile.preferred_language}
              />
            </div>
          ),
          playback: <PlaybackCard />,
          security: (
            <div className="flex flex-col gap-6">
              <PasswordCard />
              <SignOutCard />
            </div>
          ),
        }}
      />
    </div>
  );
}

const SECTIONS = [
  { id: 'overview', label: 'profile.tabs.overview' },
  { id: 'profile', label: 'profile.tabs.profile' },
  { id: 'playback', label: 'profile.tabs.playback' },
  { id: 'security', label: 'profile.tabs.security' },
] as const satisfies readonly { id: string; label: MessageKey }[];
type SectionId = (typeof SECTIONS)[number]['id'];

/** Who you are, always visible: picture, name, role and e-mail. */
function ProfileHeader({ name, url, role }: { name: string; url: string | null; role: AppRole }) {
  const user = useUser();
  return (
    <header className="border-border bg-surface flex items-center gap-4 rounded-2xl border p-4 sm:gap-5 sm:p-5">
      <Avatar name={name} url={url} size="lg" />
      <div className="min-w-0">
        <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold sm:text-3xl">
          <span className="truncate">{name}</span> <RoleBadge role={role} />
        </h1>
        <p className="text-muted truncate text-sm">{user.email}</p>
      </div>
    </header>
  );
}

/** The sections of the profile, one at a time; the one open is kept in the address (?tab=). */
function ProfileSections({ panels }: { panels: Record<SectionId, ReactNode> }) {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const asked = params.get('tab');
  const active: SectionId = SECTIONS.some((x) => x.id === asked)
    ? (asked as SectionId)
    : 'overview';
  const open = (id: SectionId) =>
    setParams(id === 'overview' ? {} : { tab: id }, { replace: true });

  // Arrow keys move between sections, as in any tab list.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? -1
          : 0;
    if (!step) return;
    e.preventDefault();
    const i = SECTIONS.findIndex((x) => x.id === active);
    const next = SECTIONS[(i + step + SECTIONS.length) % SECTIONS.length]!;
    open(next.id);
    document.getElementById(`profile-tab-${next.id}`)?.focus();
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[13rem_1fr]">
      <div
        role="tablist"
        aria-label={t('nav.profile')}
        aria-orientation="vertical"
        onKeyDown={onKeyDown}
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:sticky lg:top-24 lg:mx-0 lg:flex-col lg:self-start lg:overflow-visible lg:px-0"
      >
        {SECTIONS.map((x) => {
          const on = x.id === active;
          return (
            <button
              key={x.id}
              id={`profile-tab-${x.id}`}
              type="button"
              role="tab"
              aria-selected={on}
              aria-controls={`profile-panel-${x.id}`}
              tabIndex={on ? 0 : -1}
              onClick={() => open(x.id)}
              className={`min-h-11 shrink-0 rounded-full px-5 text-left text-sm font-semibold whitespace-nowrap transition-colors lg:rounded-xl ${
                on ? 'bg-accent text-bg' : 'text-muted hover:bg-surface hover:text-text'
              }`}
            >
              {t(x.label)}
            </button>
          );
        })}
      </div>
      <div
        key={active}
        id={`profile-panel-${active}`}
        role="tabpanel"
        aria-labelledby={`profile-tab-${active}`}
        className="max-w-2xl min-w-0 animate-[cp-appear_.3s_ease-out]"
      >
        {panels[active]}
      </div>
    </div>
  );
}

function AvatarCard({ name, url }: { name: string; url: string | null; role: AppRole }) {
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
    await supabase.auth.signOut();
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

function FamilyCard() {
  const { t } = useI18n();
  const user = useUser();
  const { data: family, isPending, isError } = useFamily();

  return (
    <Card title={t('profile.family')}>
      {isPending ? (
        <Spinner className="text-accent size-6" />
      ) : isError ? (
        <Alert tone="error">{t('error.generic')}</Alert>
      ) : (
        <ul className="flex flex-col gap-3">
          {family.map((member) => (
            <li key={member.id} className="flex items-center gap-3">
              <Avatar name={member.display_name} url={member.avatar_url} />
              <span className="truncate font-medium">{member.display_name}</span>
              {member.id === user.id && (
                <span className="bg-surface-2 text-muted ml-auto rounded-full px-2 py-0.5 text-xs">
                  {t('profile.you')}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
