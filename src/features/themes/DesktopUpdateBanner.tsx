import { useEffect, useState } from 'react';
import { PotatoLogo } from '@/components/PotatoLogo';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/i18n';
import { inDesktopApp } from '@/lib/desktop';
import type { DesktopUpdate } from './DesktopIconSync';

/**
 * Desktop app only. When the app opens and a newer one is out, a bar at the bottom asks
 * whether to update. Choosing Update covers the app with a loading screen until the new
 * version is in and the app restarts by itself; Later just closes it.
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
    (update.status === 'downloading' || (readyNow && !stuck)) && (clicked || update.chosen);
  if (blocking) {
    return (
      <div
        role="alertdialog"
        aria-busy
        className="bg-bg fixed inset-0 z-[100] grid place-items-center bg-[radial-gradient(44rem_28rem_at_50%_42%,rgb(245_181_68/0.14),transparent)] p-6"
      >
        <div className="flex w-full max-w-md animate-[cp-appear_.4s_ease-out] flex-col items-center gap-7 text-center">
          <PotatoLogo className="cp-potato size-28 drop-shadow-[0_14px_36px_rgb(245_181_68/0.35)]" />
          <div>
            <p className="text-2xl font-bold tracking-tight">
              {t('update.downloading', { version: update.version ?? '' })}
            </p>
            <p className="text-muted mt-2">{t('update.wait')}</p>
          </div>
          <div className="h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-white/10">
            <div
              className="bg-accent h-full rounded-full transition-[width] duration-300"
              style={{ width: `${update.status === 'ready' ? 100 : (update.percent ?? 0)}%` }}
            />
          </div>
          <p className="text-muted -mt-3 text-sm font-medium tabular-nums">
            {update.status === 'ready' ? t('update.restarting') : `${update.percent ?? 0}%`}
          </p>
        </div>
      </div>
    );
  }

  if (later) return null;
  const downloading = update.status === 'downloading';
  const manual = update.status === 'manual';
  return (
    <div className="cp-update pointer-events-none fixed inset-x-4 bottom-20 z-50 flex justify-center md:bottom-6">
      <div
        role="status"
        className="cp-glass pointer-events-auto relative flex w-full max-w-2xl animate-[cp-rise_.5s_cubic-bezier(.22,1,.36,1)] flex-wrap items-center gap-x-4 gap-y-3 overflow-hidden rounded-[1.75rem] py-3 pr-3 pl-4 sm:flex-nowrap sm:rounded-full"
      >
        <PotatoLogo className="size-11 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">
            {t('update.available', { version: update.version ?? '' })}
          </p>
          <p className="text-muted truncate text-[13px] leading-snug">
            {t(manual ? 'update.manualHint' : 'update.availableHint')}
          </p>
        </div>
        {downloading ? (
          <span className="text-muted pr-4 text-sm font-medium tabular-nums">
            {update.percent ?? 0}%
          </span>
        ) : (
          <div className="flex w-full shrink-0 justify-end gap-1 sm:w-auto">
            <Button variant="ghost" onClick={() => setLater(true)}>
              {t('update.later')}
            </Button>
            <Button
              onClick={() => {
                setClicked(true);
                window.couchDesktop?.installUpdate?.();
              }}
            >
              {t(manual ? 'update.download' : 'update.now')}
            </Button>
          </div>
        )}
        {downloading && (
          <span
            aria-hidden
            className="bg-accent absolute bottom-0 left-0 h-0.5 transition-[width] duration-300"
            style={{ width: `${update.percent ?? 0}%` }}
          />
        )}
      </div>
    </div>
  );
}
