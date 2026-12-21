import { useMutation, useQueryClient } from '@tanstack/react-query';
import { profileKeys } from '@/features/profiles/hooks';
import { supabase } from '@/lib/supabase';

export function useRequestAccess() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('request_access');
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: profileKeys.all }),
  });
}
