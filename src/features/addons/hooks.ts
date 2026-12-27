import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/components/toast/toast';
import { useI18n } from '@/i18n/i18n';
import type { Addon } from '@/lib/database.types';
import { fetchAddons, installAddon, removeAddon, reorderAddons, setAddonEnabled } from './api';
import { fetchManifest, normalizeManifestUrl, type ParsedManifest } from './manifest';
import { addonGet, isPortugueseChannel, parseMetas, resourceUrl } from './stremio';

export const addonKeys = {
  all: ['addons'] as const,
};

export function useAddons() {
  return useQuery({ queryKey: addonKeys.all, queryFn: fetchAddons });
}

/** What the rest of the site uses: enabled addons, in back-office order. */
export function useEnabledAddons() {
  return useQuery({
    queryKey: addonKeys.all,
    queryFn: fetchAddons,
    staleTime: 5 * 60 * 1000,
    select: (addons) => addons.filter((a) => a.enabled),
  });
}

const ADDON_STALE = 10 * 60 * 1000;

export function useAddonCatalog(addon: Addon, type: string, catalogId: string) {
  return useQuery({
    queryKey: ['addon', addon.id, addon.updated_at, 'catalog', type, catalogId],
    queryFn: async ({ signal }) => {
      // Live TV: ask for the Portuguese channels (the whole list is thousands of channels).
      if (type === 'tv') {
        const lists = await Promise.allSettled(
          ['PT:', 'RTP'].map(async (search) =>
            parseMetas(
              await addonGet(
                resourceUrl(addon.manifest_url, 'catalog', type, catalogId, { search }),
                signal,
              ),
              100,
            ),
          ),
        );
        if (lists.every((l) => l.status === 'rejected')) throw new Error('catalog failed');
        const seen = new Set<string>();
        return lists
          .flatMap((l) => (l.status === 'fulfilled' ? l.value : []))
          .filter((m) => isPortugueseChannel(m.name) && !seen.has(m.id) && seen.add(m.id));
      }
      return parseMetas(
        await addonGet(resourceUrl(addon.manifest_url, 'catalog', type, catalogId), signal),
      );
    },
    staleTime: ADDON_STALE,
    retry: 1,
  });
}

function useInvalidateAddons() {
  const queryClient = useQueryClient();
  return () => void queryClient.invalidateQueries({ queryKey: addonKeys.all });
}

/** Normalise + fetch + validate a manifest without saving anything. */
export function usePreviewManifest() {
  return useMutation({
    mutationFn: async (input: string) => {
      const url = normalizeManifestUrl(input);
      return { url, manifest: await fetchManifest(url) };
    },
  });
}

export function useInstallAddon() {
  const invalidate = useInvalidateAddons();
  const { t } = useI18n();
  return useMutation({
    mutationFn: ({
      url,
      manifest,
      position,
    }: {
      url: string;
      manifest: ParsedManifest;
      position: number;
    }) => installAddon(url, manifest, position),
    onSuccess: (_d, { manifest }) =>
      toast.success(t('toast.addonInstalled'), { detail: manifest.name }),
    onError: () => toast.error(t('toast.error')),
    onSettled: invalidate,
  });
}

export function useToggleAddon() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateAddons();
  return useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) => setAddonEnabled(id, enabled),
    onMutate: ({ id, enabled }) => {
      queryClient.setQueryData<Addon[]>(addonKeys.all, (old) =>
        old?.map((a) => (a.id === id ? { ...a, enabled } : a)),
      );
    },
    onSettled: invalidate,
  });
}

export function useReorderAddons() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateAddons();
  return useMutation({
    mutationFn: (ordered: Addon[]) => reorderAddons(ordered.map((a) => a.id)),
    onMutate: (ordered) => {
      queryClient.setQueryData<Addon[]>(addonKeys.all, ordered);
    },
    onSettled: invalidate,
  });
}

export function useRemoveAddon() {
  const invalidate = useInvalidateAddons();
  const { t } = useI18n();
  return useMutation({
    mutationFn: removeAddon,
    onSuccess: () => toast.info(t('toast.addonRemoved')),
    onError: () => toast.error(t('toast.error')),
    onSettled: invalidate,
  });
}
