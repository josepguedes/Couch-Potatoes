import { Link } from 'react-router-dom';
import { BetaBadge } from '@/components/BetaBadge';
import { LanguageToggle } from '@/components/LanguageToggle';
import { PotatoLogo } from '@/components/PotatoLogo';
import { Button } from '@/components/ui/Button';
import { DownloadButtons } from '@/features/landing/ui';
import { useI18n } from '@/i18n/i18n';
import { supabase } from '@/lib/supabase';

/** Shown instead of the player when someone signs in on the website during the beta. */
export function WebPausedPage({ admin }: { admin: boolean }) {
  const { t } = useI18n();
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex justify-end p-4">
        <LanguageToggle />
      </header>
      <main className="grid flex-1 place-items-center px-4 pb-16">
        <div className="border-border bg-surface w-full max-w-lg rounded-2xl border p-8 text-center">
          <PotatoLogo className="mx-auto size-16" />
          <BetaBadge className="mt-4 inline-block" />
          <h1 className="mt-3 text-2xl font-bold">{t('beta.web.title')}</h1>
          <p className="text-muted mt-2">{t('beta.web.body')}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <DownloadButtons />
          </div>
          <div className="mt-6 flex flex-col gap-2">
            {admin && (
              <Link
                to="/admin"
                className="border-border hover:border-accent rounded-lg border px-4 py-2.5 text-sm font-semibold"
              >
                {t('beta.web.admin')}
              </Link>
            )}
            <Button variant="ghost" onClick={() => supabase.auth.signOut()}>
              {t('auth.signOut')}
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
