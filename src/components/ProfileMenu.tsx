import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar } from '@/components/Avatar';
import { NavIcon, type NavIconName } from '@/components/NavIcons';
import { RoleBadge } from '@/components/RoleBadge';
import { isAdminRole } from '@/features/admin/permissions';
import { useChangeLanguage, useMyProfile } from '@/features/profiles/hooks';
import { useI18n } from '@/i18n/i18n';
import { supabase } from '@/lib/supabase';

/** The avatar in the header opens a menu: profile, library, back office, sign out. */
export function ProfileMenu({ variant = 'app' }: { variant?: 'app' | 'public' }) {
  const { t, lang } = useI18n();
  const changeLanguage = useChangeLanguage();
  const { data: profile } = useMyProfile();
  const [open, setOpen] = useState(false);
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

  const pub = variant === 'public';
  const adminItem = isAdminRole(profile?.role)
    ? [{ to: '/admin', label: t('nav.admin'), icon: 'admin' as const }]
    : [];
  const items: { to: string; label: string; icon: NavIconName }[] = pub
    ? [{ to: '/download', label: t('landing.nav.download'), icon: 'later' }, ...adminItem]
    : [
        { to: '/profile', label: t('nav.profile'), icon: 'user' },
        { to: '/library', label: t('nav.library'), icon: 'library' },
        { to: '/library#later', label: t('home.myList'), icon: 'later' },
        { to: '/coming-soon', label: t('nav.comingSoon'), icon: 'soon' },
        { to: '/help', label: t('nav.help'), icon: 'help' },
        ...adminItem,
      ];

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('nav.profile')}
        onClick={() => setOpen((v) => !v)}
        className="group grid size-10 place-items-center rounded-full transition-colors hover:bg-white/10 active:scale-95"
      >
        <Avatar
          name={profile?.display_name ?? ''}
          url={profile?.avatar_url}
          size="sm"
          letters={pub ? 1 : 2}
          className={`ring-1 transition-shadow ${
            open ? 'ring-white/60' : 'ring-white/20 group-hover:ring-white/50'
          }`}
        />
      </button>

      {open && (
        <div
          role="menu"
          className="border-border bg-surface absolute right-0 mt-3 w-64 animate-[cp-appear_.18s_ease-out] overflow-hidden rounded-2xl border shadow-2xl shadow-black/60"
        >
          <div className="border-border flex items-center gap-3 border-b p-4">
            <Avatar name={profile?.display_name ?? ''} url={profile?.avatar_url} size="sm" />
            <div className="min-w-0 leading-tight">
              <p className="truncate font-semibold">{profile?.display_name}</p>
              {profile?.role && <RoleBadge role={profile.role} />}
            </div>
          </div>
          <div className="p-1.5">
            {items.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                role="menuitem"
                onClick={() => setOpen(false)}
                className="hover:bg-surface-2 flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium"
              >
                <NavIcon name={item.icon} className="text-muted size-5" />
                {item.label}
              </Link>
            ))}
            <button
              type="button"
              role="menuitem"
              onClick={() => changeLanguage(lang === 'en' ? 'pt' : 'en')}
              className="hover:bg-surface-2 flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium"
            >
              <NavIcon name="globe" className="text-muted size-5" />
              <span className="flex-1 text-left">{t('lang.label')}</span>
              <span className="text-muted text-xs font-semibold uppercase">
                {lang === 'en' ? 'English' : 'Português'}
              </span>
            </button>
            <div className="bg-border my-1.5 h-px" />
            <button
              type="button"
              role="menuitem"
              onClick={() => void supabase.auth.signOut()}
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
