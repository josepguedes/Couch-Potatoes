import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/auth-context';
import { createViewer, deleteViewer, renameViewer, saveViewerAvatars } from './api';
import { readViewerAvatars, withViewerAvatar, type AvatarId } from './avatars';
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
    /** null goes back to the initials. The new picture arrives with the session's update. */
    setAvatar: useMutation({
      mutationFn: ({
        id,
        avatar,
        existing,
      }: {
        id: string;
        avatar: AvatarId | null;
        existing: string[];
      }) =>
        saveViewerAvatars(
          withViewerAvatar(readViewerAvatars(user?.user_metadata), id, avatar, existing),
        ),
    }),
  };
}
