import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/i18n';
import { sayOnTv } from '@/features/cast/tv';
import { inTvApp } from '@/lib/desktop';
import { supabase } from '@/lib/supabase';

const BEAT_MS = 30_000;

/** A random id for this device, kept so the same device keeps its own place. */
function deviceId(): string {
  try {
    let id = localStorage.getItem('cp.device');
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem('cp.device', id);
    }
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

/** Asks the server for one of the account's 2 playing places. Errors let playback go on. */
async function claim(device: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('claim_stream', { device });
  return error ? true : data !== false;
}

/**
 * An account can play on 2 devices at once. This holds one place while the player is open
 * (renewing it every 30 s) and says so when both are taken.
 */
export function StreamGate({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const { t } = useI18n();
  const [state, setState] = useState<'checking' | 'ok' | 'busy'>('checking');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const device = deviceId();
    let alive = true;
    const beat = async () => {
      const ok = await claim(device);
      if (alive) setState(ok ? 'ok' : 'busy');
      return ok;
    };
    void beat();
    const timer = setInterval(() => void beat(), BEAT_MS);
    return () => {
      alive = false;
      clearInterval(timer);
      void supabase.rpc('release_stream', { device });
    };
  }, [attempt]);

  // On a television this page is behind: it is said there, and the film is given up on.
  const refused = inTvApp && state === 'busy';
  useEffect(() => {
    if (!refused) return;
    sayOnTv(t('stream.busy'));
    onClose();
  }, [refused, t, onClose]);

  if (state === 'ok') return <>{children}</>;
  if (state === 'checking') return <div className="fixed inset-0 z-[100] bg-black" />;
  return (
    <div
      role="alertdialog"
      className="app:bg-bg/85 app:backdrop-blur-2xl fixed inset-0 z-[100] grid place-items-center bg-black/90 p-6 text-center"
    >
      <div className="cp-dialog app:p-9 flex max-w-sm flex-col items-center gap-4">
        <h2 className="text-xl font-bold">{t('stream.busy')}</h2>
        <p className="text-muted text-sm">{t('stream.busyHint')}</p>
        <div className="flex gap-2">
          <Button onClick={() => setAttempt((n) => n + 1)}>{t('stream.retry')}</Button>
          <Button variant="ghost" onClick={onClose}>
            {t('common.close')}
          </Button>
        </div>
      </div>
    </div>
  );
}
