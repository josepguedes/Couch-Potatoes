import { Alert } from '@/components/ui/Alert';
import { askFirst } from '@/components/confirm/confirm';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/i18n';
import { useSupportActions, useSupportRequests } from './hooks';

/** Back office: the messages sent from the Support page, open ones first. */
export function SupportAdminPage() {
  const { t, lang } = useI18n();
  const { data, isPending, isError, refetch } = useSupportRequests();
  const { setStatus, remove } = useSupportActions();

  if (isPending) return <Spinner />;
  if (isError) {
    return (
      <div className="flex flex-col gap-3">
        <Alert tone="error">{t('admin.support.error')}</Alert>
        <Button variant="secondary" onClick={() => refetch()}>
          {t('common.retry')}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="text-muted text-sm">{t('admin.support.hint')}</p>

      {data.length === 0 ? (
        <p className="border-border text-muted rounded-2xl border border-dashed p-8 text-center">
          {t('admin.support.empty')}
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {data.map((r) => (
            <li
              key={r.id}
              className={`cp-panel flex flex-col gap-2 p-4 sm:p-5 ${r.status === 'done' ? 'opacity-60' : ''}`}
            >
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-semibold">{r.name}</span>
                <a href={`mailto:${r.email}`} className="text-accent text-sm hover:underline">
                  {r.email}
                </a>
                <span className="bg-surface-2 rounded-full px-2.5 py-0.5 text-xs font-medium">
                  {t(`support.topic.${r.topic}`)}
                </span>
                <time className="text-muted ml-auto text-xs" dateTime={r.created_at}>
                  {new Date(r.created_at).toLocaleString(lang)}
                </time>
              </div>
              <p className="leading-relaxed whitespace-pre-line">{r.message}</p>
              <div className="flex gap-2 pt-1">
                <Button
                  variant="secondary"
                  className="min-h-9"
                  onClick={() =>
                    setStatus.mutate({ id: r.id, status: r.status === 'open' ? 'done' : 'open' })
                  }
                >
                  {t(r.status === 'open' ? 'admin.support.markDone' : 'admin.support.reopen')}
                </Button>
                <Button
                  variant="danger"
                  className="min-h-9"
                  onClick={() => {
                    void askFirst(t('admin.support.confirmDelete'), t('admin.support.delete')).then(
                      (ok) => ok && remove.mutate(r.id),
                    );
                  }}
                >
                  {t('admin.support.delete')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
