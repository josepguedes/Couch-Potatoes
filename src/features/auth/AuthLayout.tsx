import { Link, Outlet } from 'react-router-dom';
import { LanguageToggle } from '@/components/LanguageToggle';
import { useI18n } from '@/i18n/i18n';

export function AuthLayout() {
  const { t } = useI18n();

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden">
      {/* Slow drifting lights */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="cp-orb cp-orb-a -top-24 -left-24 size-[28rem] bg-amber-400/25" />
        <div className="cp-orb cp-orb-b top-1/3 -right-32 size-[26rem] bg-violet-500/20" />
        <div className="cp-orb cp-orb-c -bottom-32 left-1/4 size-[24rem] bg-teal-400/15" />
        <div className="absolute inset-0 [background-image:linear-gradient(rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.03)_1px,transparent_1px)] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)] [background-size:44px_44px]" />
      </div>

      <header className="relative flex items-center justify-between px-4 py-4 sm:px-8">
        <Link to="/login" className="flex items-center gap-2 font-semibold">
          <img src="/favicon.svg" alt="" className="size-9" />
          <span>{t('app.name')}</span>
        </Link>
        <LanguageToggle />
      </header>

      <main className="relative grid flex-1 place-items-center px-4 py-8">
        <div className="flex w-full max-w-sm flex-col items-center gap-6">
          <div className="flex flex-col items-center gap-3 text-center">
            <img
              src="/favicon.svg"
              alt=""
              className="cp-bob size-16 drop-shadow-[0_8px_24px_rgba(245,181,68,0.45)]"
            />
            <p className="text-muted text-sm">{t('auth.tagline')}</p>
          </div>
          <div className="border-border bg-surface/80 w-full animate-[cp-rise_.6s_ease-out] rounded-2xl border p-6 shadow-2xl shadow-black/40 backdrop-blur-xl sm:p-8">
            <Outlet />
          </div>
        </div>
      </main>

      <footer className="text-muted relative px-4 py-4 text-center text-xs">
        {t('footer.tmdb')}
      </footer>
    </div>
  );
}
