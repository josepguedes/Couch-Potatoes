import { LanguageToggle } from '@/components/LanguageToggle';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/i18n';
import { supabase } from '@/lib/supabase';

export function BannedPage({ name }: { name: string }) {
  const { t } = useI18n();
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex justify-end p-4">
        <LanguageToggle />
      </header>
      <main className="grid flex-1 place-items-center px-4 pb-16">
        <div className="border-danger/40 bg-surface w-full max-w-md rounded-2xl border p-8 text-center">
          <div aria-hidden className="text-5xl">
            🚫
          </div>
          <h1 className="mt-4 text-2xl font-bold">{t('banned.title', { name })}</h1>
          <p className="text-muted mt-2">{t('banned.body')}</p>
          <div className="mt-6">
            <Button variant="ghost" onClick={() => supabase.auth.signOut()}>
              {t('auth.signOut')}
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
