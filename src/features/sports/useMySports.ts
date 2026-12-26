import { useState } from 'react';
import { useAuth } from '@/features/auth/auth-context';
import { useViewers } from '@/features/viewers/context';

const read = (key: string): string[] | null => {
  try {
    const found: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    return Array.isArray(found) ? found.filter((s): s is string => typeof s === 'string') : null;
  } catch {
    return null;
  }
};

/** The sports chosen by whoever is watching, kept on this device; null before the first choice. */
export function useMySports() {
  const { user } = useAuth();
  const { active } = useViewers();
  const key = `cp.sports.${user?.id ?? ''}.${active?.id ?? ''}`;
  const [saved, setSaved] = useState(() => ({ key, sports: read(key) }));
  if (saved.key !== key) setSaved({ key, sports: read(key) });
  const save = (sports: string[]) => {
    try {
      localStorage.setItem(key, JSON.stringify(sports));
    } catch {
      // Private window: kept until the page is left.
    }
    setSaved({ key, sports });
  };
  return [saved.sports, save] as const;
}
