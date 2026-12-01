import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/components/toast/toast';
import { useI18n } from '@/i18n/i18n';
import type { SiteTheme, ThemeMode } from '@/lib/database.types';
import { fetchThemes, updateTheme } from './api';

const KEY = ['site-themes'] as const;

/** The site's themes. Refreshed now and then so a change reaches people who stay on a page. */
export function useSiteThemes() {
  return useQuery({
    queryKey: KEY,
    queryFn: fetchThemes,
    staleTime: 60_000,
    // Nothing to refresh while the table doesn't exist.
    refetchInterval: (q) => (q.state.data?.length ? 5 * 60_000 : false),
    refetchOnWindowFocus: true,
    retry: 1,
  });
}

/** Admin: change a theme; the whole site follows. */
export function useUpdateTheme() {
  const queryClient = useQueryClient();
  const { t } = useI18n();
  return useMutation({
    mutationFn: ({ id, ...change }: { id: string; mode?: ThemeMode; snow?: boolean }) =>
      updateTheme(id, change),
    onMutate: ({ id, ...change }) => {
      const before = queryClient.getQueryData<SiteTheme[]>(KEY);
      queryClient.setQueryData<SiteTheme[]>(KEY, (old) =>
        old?.map((th) => (th.id === id ? { ...th, ...change } : th)),
      );
      return { before };
    },
    onSuccess: () => toast.success(t('themes.saved')),
    onError: (_e, _v, ctx) => {
      if (ctx?.before) queryClient.setQueryData(KEY, ctx.before);
      toast.error(t('toast.error'));
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: KEY }),
  });
}
