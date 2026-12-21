import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { LanguageToggle } from '@/components/LanguageToggle';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import type { Access } from '@/features/access/access';
import { useRequestAccess } from '@/features/access/useRequestAccess';
import { profileKeys } from '@/features/profiles/hooks';
import { useI18n } from '@/i18n/i18n';
import { supabase } from '@/lib/supabase';

export function PendingApprovalPage({ name, access }: { name: string; access: Access }) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [checking, setChecking] = useState(false);
  const request = useRequestAccess();
  const state = access === 'none' || access === 'rejected' ? access : 'requested';

  async function checkAgain() {
    setChecking(true);
    await queryClient.invalidateQueries({ queryKey: profileKeys.all });
    setChecking(false);
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex justify-end p-4">
        <LanguageToggle />
      </header>
      <main className="grid flex-1 place-items-center px-4 pb-16">
        <div className="border-border bg-surface w-full max-w-md rounded-2xl border p-8 text-center">
          <div aria-hidden className="text-5xl">
            🛋️
          </div>
          <h1 className="mt-4 text-2xl font-bold">{t(`pending.${state}.title`, { name })}</h1>
          <p className="text-muted mt-2">{t(`pending.${state}.body`)}</p>
          {request.isError && <Alert tone="error">{t('error.generic')}</Alert>}
          <div className="mt-6 flex flex-col gap-2">
            {state === 'none' ? (
              <Button onClick={() => request.mutate()} loading={request.isPending}>
                {t('landing.hero.join')}
              </Button>
            ) : (
              <Button onClick={checkAgain} loading={checking}>
                {t('pending.check')}
              </Button>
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
