import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AppRole } from '@/lib/database.types';
import { profileKeys } from '@/features/profiles/hooks';
import { decide, fetchStats, fetchUsers, removeUser, setRole, type Decision } from './api';

export const adminKeys = {
  users: ['admin', 'users'] as const,
  stats: ['admin', 'stats'] as const,
};

export function useAdminUsers() {
  return useQuery({ queryKey: adminKeys.users, queryFn: fetchUsers, staleTime: 0 });
}

export function useAdminStats() {
  return useQuery({ queryKey: adminKeys.stats, queryFn: fetchStats, staleTime: 0 });
}

function useInvalidateAdmin() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['admin'] });
    void queryClient.invalidateQueries({ queryKey: profileKeys.all });
  };
}

export function useSetRole() {
  const invalidate = useInvalidateAdmin();
  return useMutation({
    mutationFn: ({ id, role }: { id: string; role: AppRole }) => setRole(id, role),
    onSettled: invalidate,
  });
}

export function useRemoveUser() {
  const invalidate = useInvalidateAdmin();
  return useMutation({ mutationFn: removeUser, onSettled: invalidate });
}

export function useDecide() {
  const invalidate = useInvalidateAdmin();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: Decision }) => decide(id, action),
    onSettled: invalidate,
  });
}
