import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { toast } from '@/components/toast/toast';
import { useAuth } from '@/features/auth/auth-context';
import { useI18n } from '@/i18n/i18n';
import type { Language, Profile } from '@/lib/database.types';
import {
  deleteAvatar,
  fetchFamily,
  fetchProfile,
  updateProfile,
  uploadAvatar,
  type ProfileUpdate,
} from './api';

export const profileKeys = {
  all: ['profiles'] as const,
  one: (id: string) => ['profiles', id] as const,
};

export function useMyProfile() {
  const { user } = useAuth();
  return useQuery({
    queryKey: profileKeys.one(user?.id ?? 'anon'),
    queryFn: () => fetchProfile(user!.id),
    enabled: Boolean(user),
  });
}

export function useFamily() {
  return useQuery({ queryKey: profileKeys.all, queryFn: fetchFamily });
}

function useApplyProfile() {
  const queryClient = useQueryClient();
  return (profile: Profile) => {
    queryClient.setQueryData(profileKeys.one(profile.id), profile);
    void queryClient.invalidateQueries({ queryKey: profileKeys.all, exact: true });
  };
}

export function useUpdateProfile() {
  const { user } = useAuth();
  const apply = useApplyProfile();
  return useMutation({
    mutationFn: (patch: ProfileUpdate) => updateProfile(user!.id, patch),
    onSuccess: apply,
  });
}

export function useAvatarUpload() {
  const { user } = useAuth();
  const { t } = useI18n();
  const apply = useApplyProfile();
  return useMutation({
    mutationFn: async (file: File) => {
      const url = await uploadAvatar(user!.id, file);
      return updateProfile(user!.id, { avatar_url: url });
    },
    onSuccess: (profile) => {
      apply(profile);
      toast.success(t('toast.avatarUpdated'));
    },
    onError: () => toast.error(t('toast.error')),
  });
}

export function useAvatarRemove() {
  const { user } = useAuth();
  const { t } = useI18n();
  const apply = useApplyProfile();
  return useMutation({
    mutationFn: async () => {
      await deleteAvatar(user!.id);
      return updateProfile(user!.id, { avatar_url: null });
    },
    onSuccess: (profile) => {
      apply(profile);
      toast.info(t('toast.avatarRemoved'));
    },
    onError: () => toast.error(t('toast.error')),
  });
}

/**
 * The saved profile language wins once per sign-in; afterwards, changing the
 * language (header toggle or profile page) goes through `useChangeLanguage`.
 */
export function useProfileLanguageSync() {
  const { data: profile } = useMyProfile();
  const { setLang } = useI18n();
  const syncedFor = useRef<string | null>(null);

  useEffect(() => {
    if (profile && syncedFor.current !== profile.id) {
      syncedFor.current = profile.id;
      setLang(profile.preferred_language);
    }
  }, [profile, setLang]);
}

export function useChangeLanguage() {
  const { setLang } = useI18n();
  const { user } = useAuth();
  const update = useUpdateProfile();
  return (lang: Language) => {
    setLang(lang);
    if (user) update.mutate({ preferred_language: lang });
  };
}
