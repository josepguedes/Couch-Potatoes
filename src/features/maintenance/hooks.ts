import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { toast } from '@/components/toast/toast';
import { isAdminRole } from '@/features/admin/permissions';
import { useMyProfile } from '@/features/profiles/hooks';
import { useI18n } from '@/i18n/i18n';
import type { SectionId, SectionState } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';
import { fetchSectionStates, setSectionState, type SectionStates } from './api';

const KEY = ['section-status'] as const;

/**
 * Listens to the table while anything on screen uses it: a change reaches every open app at once
 * (Supabase Realtime), and the value is asked for again now and then in case the line dropped.
 */
let listeners = 0;
let unlisten: (() => void) | null = null;
function listen(client: QueryClient) {
  if (listeners++ === 0) {
    const channel = supabase
      .channel('section-status')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'section_status' },
        () => void client.invalidateQueries({ queryKey: KEY }),
      )
      // Also after the connection drops and comes back: what changed meanwhile is asked for.
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') void client.invalidateQueries({ queryKey: KEY });
      });
    unlisten = () => void supabase.removeChannel(channel);
  }
  return () => {
    if (--listeners === 0) {
      unlisten?.();
      unlisten = null;
    }
  };
}

/** The state of every section, kept up to date live. */
export function useSectionStates() {
  const client = useQueryClient();
  useEffect(() => listen(client), [client]);
  return useQuery({
    queryKey: KEY,
    queryFn: fetchSectionStates,
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    retry: 1,
  });
}

/**
 * Whether this section is under maintenance for this viewer: admins are never kept out (they are
 * the ones working on it), and `admin` says so, to show them a note instead.
 */
export function useMaintenance(section: SectionId): { down: boolean; admin: boolean } {
  const { data } = useSectionStates();
  const role = useMyProfile().data?.role;
  const admin = isAdminRole(role);
  const under = data?.[section] === 'maintenance';
  return { down: under && !admin, admin: under && admin };
}

/** Back office: put a section under maintenance or open it again, for everyone at once. */
export function useSetSection() {
  const client = useQueryClient();
  const { t } = useI18n();
  return useMutation({
    mutationFn: ({ id, status }: { id: SectionId; status: SectionState }) =>
      setSectionState(id, status),
    onMutate: ({ id, status }) => {
      const before = client.getQueryData<SectionStates>(KEY);
      client.setQueryData<SectionStates>(KEY, (old) => ({ ...old, [id]: status }));
      return { before };
    },
    onSuccess: () => toast.success(t('maintenance.saved')),
    onError: (_e, _v, ctx) => {
      if (ctx?.before) client.setQueryData(KEY, ctx.before);
      toast.error(t('toast.error'));
    },
    onSettled: () => void client.invalidateQueries({ queryKey: KEY }),
  });
}
