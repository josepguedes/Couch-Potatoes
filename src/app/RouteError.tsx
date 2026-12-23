import { useEffect, useState } from 'react';
import { useRouteError } from 'react-router-dom';
import { PageLoader } from '@/components/ui/LogoLoader';
import { PotatoLogo } from '@/components/PotatoLogo';
import { Button } from '@/components/ui/Button';
import { mark } from '@/features/player/diagnostics';
import { useI18n } from '@/i18n/i18n';
import { isMissingPiece, openLatest } from '@/lib/chunks';
import { homePath } from '@/lib/desktop';

/** Instead of React's raw error: puts itself right when it can, or offers a way on. */
export function RouteError() {
  const { t } = useI18n();
  const error = useRouteError();
  const [reopening, setReopening] = useState(() => isMissingPiece(error));
  useEffect(() => {
    // Read in "Copy diagnostics".
    mark(`page error at ${window.location.pathname}: ${String(error).slice(0, 200)}`);
    if (!isMissingPiece(error) || openLatest()) return;
    const id = setTimeout(() => setReopening(false), 0);
    return () => clearTimeout(id);
  }, [error]);

  if (reopening) return <PageLoader />;
  return (
    <section role="alert" className="grid place-items-center gap-5 px-6 py-24 text-center">
      <PotatoLogo className="size-20" />
      <p className="max-w-xs text-lg font-semibold">{t('error.generic')}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button onClick={() => window.location.reload()}>{t('common.retry')}</Button>
        <Button variant="secondary" onClick={() => window.location.assign(homePath)}>
          {t('notFound.back')}
        </Button>
      </div>
    </section>
  );
}
