import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { toast } from '@/components/toast/toast';
import { isAdminRole } from '@/features/admin/permissions';
import { useMyProfile } from '@/features/profiles/hooks';
import { useI18n } from '@/i18n/i18n';
import type { Addon } from '@/lib/database.types';
import { fetchAddons, updateAddon } from './api';
import { addonKeys } from './hooks';
import { lastRefresh, REFRESH_EVERY } from './nextRefresh';
import { refreshAddons, type RefreshResult } from './refresh';

const KEY = 'cp.addonsChecked';
export const checkedHere = () => Number(localStorage.getItem(KEY)) || 0;

let running: Promise<RefreshResult> | null = null;
/** One at a time, whoever asks. */
function refreshNow(): Promise<RefreshResult> {
  running ??= refreshAddons({ list: fetchAddons, update: updateAddon })
    .then((r) => {
      // All of them failing is this computer's connection: try again soon.
      if (r.failed.length < r.checked) localStorage.setItem(KEY, String(Date.now()));
      return r;
    })
    .finally(() => (running = null));
  return running;
}

/**
 * Every 12 hours the addons are read again. The site's server does it if it has its keys; this is
 * the same from an administrator's open app or back office, the only ones who may save it.
 */
export function useAddonAutoRefresh() {
  const { data: profile } = useMyProfile();
  const admin = isAdminRole(profile?.role);
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!admin) return;
    const check = async () => {
      // Never while something plays.
      if (document.documentElement.classList.contains('cp-playing')) return;
      const addons =
        queryClient.getQueryData<Addon[]>(addonKeys.all) ?? (await fetchAddons().catch(() => []));
      if (!addons.length || Date.now() - lastRefresh(addons, checkedHere()) < REFRESH_EVERY) return;
      const r = await refreshNow().catch(() => null);
      if (r?.updated.length || (r && location.pathname.startsWith('/admin')))
        void queryClient.invalidateQueries({ queryKey: addonKeys.all });
    };
    const first = setTimeout(() => void check(), 15_000);
    const every = setInterval(() => void check(), 10 * 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(every);
    };
  }, [admin, queryClient]);
}

/** The back office's "Update now". */
export function useRefreshAddons() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: refreshNow,
    onSuccess: (r) => {
      const detail = r.updated.length ? r.updated.join(', ') : undefined;
      if (r.failed.length)
        toast.error(t('addons.refresh.some', { n: r.failed.length }), {
          detail: r.failed.map((u) => u.replace(/^https?:\/\//, '')).join(', '),
        });
      else toast.success(t(detail ? 'addons.refresh.new' : 'addons.refresh.same'), { detail });
    },
    onError: () => toast.error(t('toast.error')),
    onSettled: () => queryClient.invalidateQueries({ queryKey: addonKeys.all }),
  });
}
