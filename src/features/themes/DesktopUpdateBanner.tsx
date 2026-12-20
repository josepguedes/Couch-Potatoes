import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/i18n';
import { inDesktopApp } from '@/lib/desktop';
import type { DesktopUpdate } from './DesktopIconSync';

/**
 * Desktop app only: tells the person a newer app is out. The app downloads it in the
 * background; one click restarts it already updated.
 */
export function DesktopUpdateBanner() {
  const { t } = useI18n();
  const [update, setUpdate] = useState<DesktopUpdate>({ status: 'idle' });
  const [restarting, setRestarting] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const desktop = window.couchDesktop;
    if (!inDesktopApp || !desktop?.onUpdate) return;
    void desktop.getUpdate?.().then(setUpdate, () => {});
    return desktop.onUpdate(setUpdate);
  }, []);

  if (!inDesktopApp || hidden || update.status === 'idle') return null;

  const ready = update.status === 'ready' || update.status === 'manual';
  return (
    <div
      role="status"
      className="border-border bg-surface/95 fixed right-4 bottom-4 z-50 flex max-w-sm items-center gap-3 rounded-2xl border p-4 shadow-2xl shadow-black/50 backdrop-blur"
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">
          {t(ready ? 'update.ready' : 'update.downloading', { version: update.version ?? '' })}
        </p>
        <p className="text-muted text-xs">
          {update.status === 'downloading'
            ? t('update.progress', { percent: update.percent ?? 0 })
            : t(update.status === 'manual' ? 'update.manualHint' : 'update.readyHint')}
        </p>
      </div>
      {ready && (
        <Button
          loading={restarting}
          onClick={() => {
            setRestarting(update.status === 'ready');
            window.couchDesktop?.installUpdate?.();
          }}
        >
          {t(update.status === 'manual' ? 'update.download' : 'update.restart')}
        </Button>
      )}
      {!restarting && (
        <button
          type="button"
          onClick={() => setHidden(true)}
          aria-label={t('common.close')}
          className="text-muted hover:text-text -mr-1 grid size-8 shrink-0 place-items-center rounded-full hover:bg-white/10"
        >
          ✕
        </button>
      )}
    </div>
  );
}
