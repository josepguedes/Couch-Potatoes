import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/i18n';
import { inDesktopApp } from '@/lib/desktop';
import type { DesktopUpdate } from './DesktopIconSync';

/**
 * Desktop app only: tells the person a newer app is out. Nothing is downloaded until they
 * press Update; then the app downloads it and restarts already updated.
 */
export function DesktopUpdateBanner() {
  const { t } = useI18n();
  const [update, setUpdate] = useState<DesktopUpdate>({ status: 'idle' });
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const desktop = window.couchDesktop;
    if (!inDesktopApp || !desktop?.onUpdate) return;
    void desktop.getUpdate?.().then(setUpdate, () => {});
    return desktop.onUpdate(setUpdate);
  }, []);

  if (!inDesktopApp || hidden || update.status === 'idle') return null;

  const busy = update.status === 'downloading' || update.status === 'ready';
  const canAct = update.status === 'available' || update.status === 'manual';
  return (
    <div
      role="status"
      className="border-border bg-surface/95 fixed right-4 bottom-4 z-50 flex max-w-sm items-center gap-3 rounded-2xl border p-4 shadow-2xl shadow-black/50 backdrop-blur"
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">
          {t(busy ? 'update.downloading' : 'update.available', { version: update.version ?? '' })}
        </p>
        <p className="text-muted text-xs">
          {update.required
            ? t('update.required')
            : busy
              ? t('update.progress', { percent: update.percent ?? 0 })
              : t(update.status === 'manual' ? 'update.manualHint' : 'update.availableHint')}
        </p>
      </div>
      {canAct && (
        <Button onClick={() => window.couchDesktop?.installUpdate?.()}>
          {t(update.status === 'manual' ? 'update.download' : 'update.now')}
        </Button>
      )}
      {!busy && (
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
