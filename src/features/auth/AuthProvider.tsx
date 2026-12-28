import { useQueryClient } from '@tanstack/react-query';
import type { Session } from '@supabase/supabase-js';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import { clearSignedIn, storedSessionExpired } from './sessionPolicy';
import { AuthContext, type AuthState } from './auth-context';

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let lastUser: string | null = null;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      // A stored login older than 3 months ends.
      if (data.session && storedSessionExpired()) {
        await supabase.auth.signOut({ scope: 'local' });
        if (!active) return;
        setSession(null);
      } else {
        setSession(data.session);
      }
      setLoading(false);
    });

    // Keep this callback synchronous: calling other supabase methods inside it can deadlock.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      setLoading(false);
      // A new sign-in must show up everywhere at once (header avatar, role), no refresh needed.
      // Deferred: calling supabase from inside this callback can deadlock.
      if (event === 'SIGNED_IN' && next && lastUser !== next.user.id) {
        lastUser = next.user.id;
        setTimeout(() => void queryClient.invalidateQueries({ queryKey: ['profiles'] }), 0);
      }
      if (event === 'SIGNED_OUT') {
        lastUser = null;
        clearSignedIn();
        queryClient.clear();
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [queryClient]);

  const value = useMemo<AuthState>(
    () => ({ session, user: session?.user ?? null, loading }),
    [session, loading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
