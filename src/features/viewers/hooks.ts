import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/auth-context';
import { createViewer, deleteViewer, renameViewer } from './api';
import { viewerKeys } from './context';

export function useViewerMutations() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: viewerKeys.all(user?.id ?? '') });
  return {
    create: useMutation({ mutationFn: createViewer, onSuccess: refresh }),
    rename: useMutation({
      mutationFn: ({ id, name }: { id: string; name: string }) => renameViewer(id, name),
      onSuccess: refresh,
    }),
    remove: useMutation({ mutationFn: deleteViewer, onSuccess: refresh }),
  };
}
