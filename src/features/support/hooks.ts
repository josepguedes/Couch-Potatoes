import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteSupportRequest, fetchSupportRequests, setSupportStatus } from './api';

const KEY = ['admin', 'support'] as const;

export function useSupportRequests() {
  return useQuery({ queryKey: KEY, queryFn: fetchSupportRequests, staleTime: 0 });
}

export function useSupportActions() {
  const queryClient = useQueryClient();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: KEY });
  return {
    setStatus: useMutation({
      mutationFn: ({ id, status }: { id: number; status: 'open' | 'done' }) =>
        setSupportStatus(id, status),
      onSettled: refresh,
    }),
    remove: useMutation({ mutationFn: deleteSupportRequest, onSettled: refresh }),
  };
}
