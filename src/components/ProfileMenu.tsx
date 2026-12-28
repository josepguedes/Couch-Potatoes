import { useContext, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar } from '@/components/Avatar';
import { NavIcon, type NavIconName } from '@/components/NavIcons';
import { RoleBadge } from '@/components/RoleBadge';
import { useMyUnread } from '@/features/access/chat/hooks';
import { UnreadBadge } from '@/features/access/chat/UnreadBadge';
import { isAdminRole } from '@/features/admin/permissions';
import { useAuth } from '@/features/auth/auth-context';
import { useMyProfile } from '@/features/profiles/hooks';
import { readViewerAvatars } from '@/features/viewers/avatars';
import { ViewerContext } from '@/features/viewers/context';
import { ViewerAvatar } from '@/features/viewers/ViewerAvatar';
import { useI18n } from '@/i18n/i18n';
import { inDesktopApp, newsEnabled } from '@/lib/desktop';
import { onPhone } from '@/lib/phone';
import { supabase } from '@/lib/supabase';

/** The avatar in the header opens a small menu: edit profile, back office (admins), sign out. */
export function ProfileMenu({
  variant = 'app',
  corner,
}: {
  variant?: 'app' | 'public';
  /** The account alone, on a computer: who is watching is changed in the side bar. */
  corner?: boolean;
}) {
  const { t } = useI18n();
  const { user } = useAuth();
  const { data: profile } = useMyProfile();
  const viewer = useContext(ViewerContext); // not there on the public pages
  const [open, setOpen] = useState(false);
  const chat = useMyUnread();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // Until the profile arrives, the sign-up name (or the e-mail) keeps the avatar from looking empty.
  const meta = user?.user_metadata as { display_name?: string } | undefined;
  const name = profile?.display_name ?? meta?.display_name ?? user?.email ?? '';
  const items: { to: string; label: string; icon: NavIconName }[] = [
    { to: '/profile', label: t('profile.edit'), icon: 'user' },
    ...(chat.hasChat ? [{ to: '/chat', label: t('chat.title'), icon: 'mail' as const }] : []),
    // On a phone the tabs hold only the main pages: the others are here.
    ...(onPhone && variant === 'app'
      ? [
          { to: '/coming-soon', label: t('nav.comingSoon'), icon: 'soon' as const },
          ...(newsEnabled ? [{ to: '/news', label: t('nav.news'), icon: 'news' as const }] : []),
          { to: '/support', label: t('nav.help'), icon: 'help' as const },
        ]
      : []),
    ...(!onPhone && variant === 'app'
      ? [
          { to: '/coming-soon', label: t('nav.comingSoon'), icon: 'soon' as const },
          { to: '/support', label: t('nav.help'), icon: 'help' as const },
        ]
      : []),
    ...(isAdminRole(profile?.role) && !inDesktopApp
      ? [{ to: '/admin', label: t('nav.admin'), icon: 'admin' as const }]
      : []),
  ];

  // The picture of who is watching, when they chose one.
  const watching = variant === 'app' ? viewer?.active : null;
  const hasPicture = Boolean(watching && readViewerAvatars(user?.user_metadata)[watching.id]);
  const ring = `ring-1 transition-shadow ${
    open ? 'ring-white/60' : 'ring-white/20 group-hover:ring-white/50'
  }`;

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('nav.profile')}
        onClick={() => setOpen((v) => !v)}
        className="group app:size-11 relative grid size-10 place-items-center rounded-full transition-colors hover:bg-white/10 active:scale-95"
      >
        {watching && hasPicture && !corner ? (
          <ViewerAvatar viewer={watching} className={`size-8 ${ring}`} />
        ) : (
          <Avatar
            name={name}
            url={profile?.avatar_url}
            size="sm"
            letters={variant === 'public' ? 1 : 2}
            className={ring}
          />
        )}
        {chat.unread > 0 && (
          <span aria-hidden className="bg-accent absolute top-1 right-1 size-2.5 rounded-full" />
        )}
      </button>

      {open && (
        <div
          role="menu"
          className={`app:w-72 app:rounded-3xl app:border-transparent absolute right-0 mt-3 ${corner ? 'cp-glass cp-glass-clear' : 'border-border bg-surface app:bg-surface-2'} w-64 max-w-[calc(100vw-2rem)] animate-[cp-appear_.18s_ease-out] overflow-hidden rounded-2xl border shadow-2xl shadow-black/60`}
        >
          <div className="border-border app:border-text/10 flex items-center gap-3 border-b p-4">
            <Avatar name={name} url={profile?.avatar_url} size="sm" />
            <div className="min-w-0 leading-tight">
              <p className="truncate font-semibold">{name}</p>
              {profile?.role && <RoleBadge role={profile.role} />}
            </div>
          </div>
          <div className="p-1.5">
            {items.map((item) => {
              const props = {
                role: 'menuitem',
                onClick: () => setOpen(false),
                className:
                  'hover:bg-surface-2 app:hover:bg-text/10 flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium',
              };
              const content = (
                <>
                  <NavIcon name={item.icon} className="text-muted app:text-text/70 size-5" />
                  {item.label}
                  {item.to === '/chat' && <UnreadBadge count={chat.unread} />}
                </>
              );
              // Help is the website's: from the desktop app it opens in the person's browser.
              return item.to === '/support' ? (
                <a key={item.to} href={item.to} target="_blank" rel="noreferrer" {...props}>
                  {content}
                </a>
              ) : (
                <Link key={item.to} to={item.to} {...props}>
                  {content}
                </Link>
              );
            })}
            {variant === 'app' && !corner && viewer?.active && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  viewer.switchViewer();
                }}
                className="hover:bg-surface-2 app:hover:bg-text/10 flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium"
              >
                <ViewerAvatar viewer={viewer.active} className="size-6" letters="text-[9px]" />
                <span className="min-w-0 flex-1 truncate text-left">{t('viewers.switch')}</span>
                <span className="text-muted app:text-text/70 max-w-24 truncate text-xs">
                  {viewer.active.name}
                </span>
              </button>
            )}
            <div className="bg-border app:bg-text/10 my-1.5 h-px" />
            <button
              type="button"
              role="menuitem"
              onClick={() => void supabase.auth.signOut({ scope: 'local' })}
              className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-red-300 hover:bg-red-500/10"
            >
              <NavIcon name="out" className="size-5" />
              {t('auth.signOut')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
