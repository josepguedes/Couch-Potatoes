import { useState } from 'react';
import { useAuth } from '@/features/auth/auth-context';
import { useViewers } from '@/features/viewers/context';
import { supabase } from '@/lib/supabase';
import { readPrefs, type SportPrefs } from './preferences';

const local = (key: string): unknown => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
};

/** What whoever is watching follows, kept in the account so that every device has it. */
export function useMySports() {
  const { user } = useAuth();
  const { active } = useViewers();
  const viewer = active?.id ?? '';
  const all = (user?.user_metadata?.sports ?? {}) as Record<string, unknown>;
  // Where the sports were kept before: on this device only.
  const old = `cp.sports.${user?.id ?? ''}.${viewer}`;
  const stored = all[viewer] ? readPrefs(all[viewer]) : readPrefs({ sports: local(old) });
  // Shown at once, while the account is being written.
  const [changed, setChanged] = useState<{ viewer: string; prefs: SportPrefs } | null>(null);
  const prefs = changed?.viewer === viewer ? changed.prefs : stored;

  const save = (change: Partial<SportPrefs>) => {
    const next = { ...prefs, ...change };
    setChanged({ viewer, prefs: next });
    void supabase.auth.updateUser({ data: { sports: { ...all, [viewer]: next } } });
  };
  return [prefs, save] as const;
}
