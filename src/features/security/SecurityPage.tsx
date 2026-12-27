import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { useMyProfile } from '@/features/profiles/hooks';
import { useI18n } from '@/i18n/i18n';
import { banIp, fetchBannedIps, unbanIp } from './api';

const KEY = ['admin', 'banned-ips'] as const;

/** Blocked addresses, for the owner. */
export function SecurityPage() {
  const { t } = useI18n();
  const { data: profile } = useMyProfile();
  const queryClient = useQueryClient();
  const [ip, setIp] = useState('');
  const list = useQuery({ queryKey: KEY, queryFn: fetchBannedIps, staleTime: 0 });
  const refresh = () => queryClient.invalidateQueries({ queryKey: KEY });
  const add = useMutation({ mutationFn: banIp, onSuccess: () => (setIp(''), refresh()) });
  const remove = useMutation({ mutationFn: unbanIp, onSuccess: refresh });
  const error = add.error ?? remove.error ?? list.error;

  if (profile && profile.role !== 'owner') return <Navigate to="/admin" replace />;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (ip.trim()) add.mutate(ip.trim());
  }

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <p className="text-muted text-sm">{t('security.sub')}</p>
      <form onSubmit={submit} className="flex gap-2">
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
      {list.data?.length === 0 && <p className="text-muted text-sm">{t('security.empty')}</p>}
      {!!list.data?.length && (
        <ul className="cp-panel divide-border divide-y">
          {list.data.map((row) => (
            <li key={row.ip} className="flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-mono text-sm">{row.ip}</p>
                {row.note && <p className="text-muted truncate text-xs">{row.note}</p>}
              </div>
              <Button variant="secondary" onClick={() => remove.mutate(row.ip)}>
                {t('security.unblock')}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
