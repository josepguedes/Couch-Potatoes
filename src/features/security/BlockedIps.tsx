import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/i18n';
import { BANNED_IPS, banIp, fetchBannedIps, unbanIp } from './api';

/** Blocked addresses, for the owner: block one by hand, or take a block away. */
export function BlockedIps() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [ip, setIp] = useState('');
  const list = useQuery({ queryKey: BANNED_IPS, queryFn: fetchBannedIps });
  const refresh = () => queryClient.invalidateQueries({ queryKey: BANNED_IPS });
  const add = useMutation({ mutationFn: banIp, onSuccess: () => (setIp(''), refresh()) });
  const remove = useMutation({ mutationFn: unbanIp, onSuccess: refresh });
  const error = add.error ?? remove.error ?? list.error;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (ip.trim()) add.mutate(ip.trim());
  }

  return (
    <div className="flex flex-col gap-3">
      <form onSubmit={submit} className="flex max-w-xl gap-2">
        <input
          value={ip}
          onChange={(e) => setIp(e.target.value)}
          placeholder={t('security.address')}
          aria-label={t('security.address')}
          maxLength={45}
          className="border-border bg-surface focus:border-accent min-h-11 min-w-0 flex-1 rounded-full border px-4 text-sm focus:outline-none"
        />
        <Button type="submit" loading={add.isPending} disabled={!ip.trim()}>
          {t('security.block')}
        </Button>
      </form>
      {error && (
        <Alert tone="error">
          {t('error.generic')} <span className="text-xs opacity-80">{error.message}</span>
        </Alert>
      )}
      {list.data?.length === 0 && (
        <p className="border-border text-muted rounded-2xl border border-dashed p-6 text-center">
          {t('security.empty')}
        </p>
      )}
      {!!list.data?.length && (
        <ul className="cp-panel divide-border divide-y">
          {list.data.map((row) => (
            <li key={row.ip} className="flex items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="truncate font-mono text-sm">{row.ip}</p>
                {row.note && <p className="text-muted truncate text-xs">{row.note}</p>}
              </div>
              <Button
                variant="secondary"
                disabled={remove.isPending}
                onClick={() => remove.mutate(row.ip)}
              >
                {t('security.unblock')}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
