import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/i18n';
import { inDesktopApp } from '@/lib/desktop';

/**
 * Desktop app only: says when its own streaming server didn't start (no subtitles, no
 * torrents without it) and copies what it printed, so the cause can be found.
 */
export function ServerNotice() {
  const { t } = useI18n();
  const [report, setReport] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const get = window.couchDesktop?.getServer;
    if (!inDesktopApp || !get) return;
    let timer: ReturnType<typeof setTimeout>;
    const check = () =>
      void get().then(
        (s) => {
          setReport(s && !s.running ? s.report : null);
          timer = setTimeout(check, 30_000);
        },
        () => {},
      );
    // A moment for it to start before saying anything.
    timer = setTimeout(check, 10_000);
    return () => clearTimeout(timer);
  }, []);

  if (report === null || hidden) return null;
  return (
    <div
      role="alert"
      className="border-danger/50 bg-surface/95 cp-notice fixed inset-x-4 top-20 z-40 mx-auto flex max-w-2xl flex-wrap items-center gap-3 rounded-2xl border p-4 pl-5 shadow-2xl shadow-black/60"
    >
      <span aria-hidden className="bg-danger size-2.5 shrink-0 rounded-full" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{t('server.down')}</p>
        <p className="text-muted text-xs">{t(copied ? 'server.copied' : 'server.downHint')}</p>
      </div>
      <Button
        variant="secondary"
        onClick={() => void navigator.clipboard.writeText(report).then(() => setCopied(true))}
      >
        {t('server.copy')}
      </Button>
      <Button variant="ghost" onClick={() => setHidden(true)}>
        {t('common.close')}
      </Button>
    </div>
  );
}
