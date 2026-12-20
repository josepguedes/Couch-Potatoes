import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { LogoLoader } from '@/components/ui/LogoLoader';
import { useI18n } from '@/i18n/i18n';
import { inDesktopApp } from '@/lib/desktop';
import type { DesktopUpdate } from './DesktopIconSync';

/**
 * Desktop app only. When the app opens and a newer one is out, a bar at the bottom asks
 * whether to update. Choosing Update covers the app with a loading screen until the new
 * version is in and the app restarts by itself; Later just closes the bar.
 */
export function DesktopUpdateBanner() {
  const { t } = useI18n();
  const [update, setUpdate] = useState<DesktopUpdate>({ status: 'idle' });
  const [later, setLater] = useState(false);
  const [clicked, setClicked] = useState(false);

  useEffect(() => {
    const desktop = window.couchDesktop;
    if (!inDesktopApp || !desktop?.onUpdate) return;
    void desktop.getUpdate?.().then(setUpdate, () => {});
    return desktop.onUpdate(setUpdate);
  }, []);

  // Waiting at "Restarting…" for long means the restart didn't happen: let the person act.
  const [stuck, setStuck] = useState(false);
  const readyNow = update.status === 'ready';
  useEffect(() => {
    if (!readyNow) return;
    const id = setTimeout(() => setStuck(true), 20_000);
    return () => clearTimeout(id);
  }, [readyNow]);
  if (!inDesktopApp || update.status === 'idle') return null;

  // Downloading or installing: the app waits, nothing else to do.
  const blocking =
    (update.status === 'downloading' || (readyNow && !stuck)) &&
    (clicked || update.chosen || update.required);
  if (blocking) {
    return (
      <div
        role="alertdialog"
        aria-busy
        className="bg-bg fixed inset-0 z-[100] grid place-items-center p-6"
      >
        <div className="flex max-w-sm flex-col items-center gap-5 text-center">
          <LogoLoader />
          <div>
            <p className="text-lg font-bold">
              {t('update.downloading', { version: update.version ?? '' })}
            </p>
            <p className="text-muted mt-1 text-sm">
              {update.required ? t('update.required') : t('update.wait')}
            </p>
          </div>
          <div className="h-1.5 w-64 overflow-hidden rounded-full bg-white/10">
            <div
              className="bg-accent h-full rounded-full transition-[width] duration-300"
              style={{ width: `${update.status === 'ready' ? 100 : (update.percent ?? 0)}%` }}
            />
          </div>
          <p className="text-muted text-xs tabular-nums">
            {update.status === 'ready' ? t('update.restarting') : `${update.percent ?? 0}%`}
          </p>
        </div>
      </div>
    );
  }

  if (later) return null;
  return (
    <div
      role="status"
      className="border-border bg-surface/95 fixed inset-x-0 bottom-0 z-50 flex flex-wrap items-center gap-3 border-t px-4 py-3 shadow-2xl shadow-black/60 backdrop-blur-xl lg:px-8"
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">
          {t('update.available', { version: update.version ?? '' })}
        </p>
        <p className="text-muted text-xs">
          {t(update.status === 'manual' ? 'update.manualHint' : 'update.availableHint')}
        </p>
      </div>
      {update.status === 'downloading' ? (
        <span className="text-muted text-xs tabular-nums">{update.percent ?? 0}%</span>
      ) : (
        <>
          <Button variant="ghost" onClick={() => setLater(true)}>
            {t('update.later')}
          </Button>
          <Button
            onClick={() => {
              setClicked(true);
              window.couchDesktop?.installUpdate?.();
            }}
          >
            {t(update.status === 'manual' ? 'update.download' : 'update.now')}
          </Button>
        </>
      )}
    </div>
  );
}
