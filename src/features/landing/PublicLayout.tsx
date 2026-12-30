import { Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, ScrollRestoration, useLocation } from 'react-router-dom';
import { BetaBadge } from '@/components/BetaBadge';
import { LanguageToggle } from '@/components/LanguageToggle';
import { PotatoLogo } from '@/components/PotatoLogo';
import { ProfileMenu } from '@/components/ProfileMenu';
import { PageLoader } from '@/components/ui/LogoLoader';
import { usePcLook } from '@/app/pcLook';
import { ChatNotice } from '@/features/access/chat/ChatNotice';
import { useMyAccessChat, useUnread } from '@/features/access/chat/hooks';
import { UnreadBadge } from '@/features/access/chat/UnreadBadge';
import { useAuth } from '@/features/auth/auth-context';
import { Snowfall } from '@/features/christmas/Snowfall';
import { useI18n } from '@/i18n/i18n';
import { inDesktopApp } from '@/lib/desktop';
import { onPhone } from '@/lib/phone';
import { BarLight, SiteLight } from './SiteLight';
import { lk, wrap } from './shared';
import { WebCta } from './WebCta';

const NAV = [
  { to: '/about', key: 'nav.about' },
  { to: '/download', key: 'nav.download' },
  { to: '/faq', key: 'nav.faq' },
  { to: '/support', key: 'nav.support' },
  { to: '/status', key: 'nav.status' },
] as const;

const navClass = ({ isActive }: { isActive: boolean }) =>
  `whitespace-nowrap px-1 py-1 text-sm font-medium transition-colors app:lg:rounded-full app:lg:px-4 app:lg:py-2 ${
    isActive ? 'text-text app:lg:bg-white/12' : 'text-muted hover:text-text'
  }`;

/** Header + footer shared by the public pages (what it is, download, TV, FAQ, support). */
export function PublicLayout() {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const { session } = useAuth();
  usePcLook();
  // Only there while an admin's chat with this account is open.
  const chat = useMyAccessChat();
  const unread = useUnread(chat.userId ?? '', chat.messages, false);
  const chatTab = chat.messages.length > 0 && (
    <NavLink to="/chat" className={navClass}>
      {t('chat.title')}
      <UnreadBadge count={unread} />
    </NavLink>
  );
  // On a phone's front page the bar floats over the hero until the page moves.
  const [scrolled, setScrolled] = useState(false);
  // The front page has its own button in the hero: the bar's appears once that one is gone.
  const [pastHero, setPastHero] = useState(false);
  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 24);
      setPastHero(window.scrollY > 480);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  // The installed app is only sign-in, sign-up and the films: the brochure lives on the web.
  if (inDesktopApp) return <Navigate to="/home" replace />;
  const clear = !onPhone || (pathname === '/' && !scrolled);

  return (
    <div className="app:overflow-x-clip relative isolate flex min-h-dvh flex-col overflow-x-hidden">
      <ScrollRestoration />
      <SiteLight />
      <Snowfall />

      <p className="bg-accent text-bg app:bg-accent/12 app:text-accent app:font-semibold px-4 py-1.5 text-center text-xs font-bold">
        <span className="app:rounded-full app:bg-accent/20 mr-2 rounded bg-black/15 px-1.5 py-0.5 tracking-widest uppercase">
          {t('beta.badge')}
        </span>
        {t('beta.banner')}
      </p>

      <header
        className={`sticky top-0 z-40 border-b transition-[background-color,border-color] duration-300 ${
          clear ? 'border-transparent bg-transparent' : 'border-border/60 bg-bg/85 backdrop-blur'
        }`}
      >
        {!onPhone && <BarLight />}
        <div className={`${wrap} flex h-16 items-center gap-4`}>
          <Link to="/" className="flex items-center gap-2 font-semibold">
            <PotatoLogo className="size-8" />
            <span className="hidden sm:inline">{t('app.name')}</span>
            <BetaBadge />
          </Link>
          <nav className="app:gap-1 ml-4 hidden items-center gap-5 lg:flex">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} className={navClass}>
                {t(lk(n.key))}
              </NavLink>
            ))}
            {chatTab}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <LanguageToggle />
            {session ? (
              <ProfileMenu variant="public" />
            ) : (
              <Link
                to="/login"
                className="text-muted hover:text-text hidden text-sm font-medium sm:inline"
              >
                {t(lk('nav.signin'))}
              </Link>
            )}
            <WebCta className={pathname === '/' && !pastHero ? 'invisible' : ''} />
          </div>
        </div>
        {/* On a phone the links sit in a row of their own. */}
        <nav className="border-border/60 flex gap-5 overflow-x-auto border-t px-4 py-2 lg:hidden">
          {chatTab}
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} className={navClass}>
              {t(lk(n.key))}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="flex-1">
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
      </main>

      <footer className="border-border/60 bg-surface/40 border-t">
        <div className={`${wrap} grid gap-8 py-10 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr]`}>
          <div className="flex max-w-sm flex-col gap-3">
            <div className="flex items-center gap-2 font-semibold">
              <PotatoLogo className="size-8" />
              {t('app.name')}
            </div>
            <p className="text-muted text-sm leading-relaxed">{t(lk('footer.note'))}</p>
          </div>
          <nav aria-label={t(lk('footer.product'))} className="flex flex-col gap-2 text-sm">
            <h2 className="text-xs font-semibold tracking-[0.2em] text-white/50 uppercase">
              {t(lk('footer.product'))}
            </h2>
            <Link to="/about" className="text-muted hover:text-text">
              {t(lk('nav.about'))}
            </Link>
            <Link to="/download" className="text-muted hover:text-text">
              {t(lk('nav.download'))}
            </Link>
          </nav>
          <nav aria-label={t(lk('footer.help'))} className="flex flex-col gap-2 text-sm">
            <h2 className="text-xs font-semibold tracking-[0.2em] text-white/50 uppercase">
              {t(lk('footer.help'))}
            </h2>
            <Link to="/faq" className="text-muted hover:text-text">
              {t(lk('nav.faq'))}
            </Link>
            <Link to="/support" className="text-muted hover:text-text">
              {t(lk('nav.support'))}
            </Link>
            <Link to="/status" className="text-muted hover:text-text">
              {t(lk('nav.status'))}
            </Link>
            <Link to="/contact" className="text-muted hover:text-text">
              {t(lk('nav.contact'))}
            </Link>
            <Link to="/login" className="text-muted hover:text-text">
              {t(lk('nav.signin'))}
            </Link>
          </nav>
          <nav aria-label={t(lk('footer.legal'))} className="flex flex-col gap-2 text-sm">
            <h2 className="text-xs font-semibold tracking-[0.2em] text-white/50 uppercase">
              {t(lk('footer.legal'))}
            </h2>
            <Link to="/privacy" className="text-muted hover:text-text">
              {t(lk('nav.privacy'))}
            </Link>
            <Link to="/safety" className="text-muted hover:text-text">
              {t(lk('nav.safety'))}
            </Link>
            <Link to="/terms" className="text-muted hover:text-text">
              {t(lk('nav.terms'))}
            </Link>
          </nav>
        </div>
        <div className="border-border/60 text-muted border-t px-4 py-4 text-center text-xs">
          <p>
            © {new Date().getFullYear()} {t('app.name')} · {t('footer.tmdb')}
          </p>
        </div>
      </footer>

      {unread > 0 && pathname !== '/chat' && <ChatNotice />}
    </div>
  );
}
