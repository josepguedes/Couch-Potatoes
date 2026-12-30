import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/components/toast/toast';
import { useI18n } from '@/i18n/i18n';
import type { Platform, PlatformState, PlatformStatus } from '@/lib/database.types';
import { fetchStatuses, updateStatus } from './api';
import { currentPlatform } from './platforms';

const KEY = ['platform-status'] as const;

/**
 * The status of every platform. Asked again every half minute and when the window is looked at
 * again, so a change reaches people who stay on a page. A failure keeps the last answer: an
 * unreachable status never takes an app down.
 */
export function usePlatformStatuses() {
  return useQuery({
    queryKey: KEY,
    queryFn: fetchStatuses,
    staleTime: 15_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    retry: 1,
  });
}

export const stateOf = (list: PlatformStatus[] | undefined, id: Platform): PlatformState =>
  list?.find((s) => s.id === id)?.status ?? 'operational';

/** Is the platform this page runs in down? */
export function useThisPlatformDown(): boolean {
  const { data } = usePlatformStatuses();
  return stateOf(data, currentPlatform()) === 'down';
}

/** Admin: switch a platform; everyone follows. */
export function useUpdateStatus() {
  const queryClient = useQueryClient();
  const { t } = useI18n();
  return useMutation({
    mutationFn: ({ id, status }: { id: Platform; status: PlatformState }) =>
      updateStatus(id, status),
    onMutate: ({ id, status }) => {
      const before = queryClient.getQueryData<PlatformStatus[]>(KEY);
      queryClient.setQueryData<PlatformStatus[]>(KEY, (old) =>
        old?.map((s) => (s.id === id ? { ...s, status } : s)),
      );
      return { before };
    },
    onSuccess: () => toast.success(t('status.saved')),
    onError: (_e, _v, ctx) => {
      if (ctx?.before) queryClient.setQueryData(KEY, ctx.before);
      toast.error(t('toast.error'));
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: KEY }),
  });
}
