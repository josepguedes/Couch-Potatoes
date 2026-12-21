import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useAuth } from '@/features/auth/auth-context';
import { fetchViewers } from './api';
import { ViewerContext, viewerKeys } from './context';

const LAST = (userId: string) => `cp.viewer.${userId}`;
const CONFIRMED = (userId: string) => `cp.viewer.confirmed.${userId}`;

const read = (store: Storage, key: string) => {
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
};
const write = (store: Storage, key: string, value: string | null) => {
  try {
    if (value === null) store.removeItem(key);
    else store.setItem(key, value);
  } catch {
    /* private mode: it just won't be remembered */
  }
};

/**
 * Who is watching on this device. The last choice is remembered; "Who's watching?" is asked
 * once each time the app is opened.
 */
export function ViewerProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const { data: viewers = [], isPending } = useQuery({
    queryKey: viewerKeys.all(userId),
    queryFn: fetchViewers,
    enabled: Boolean(userId),
  });
  const [chosen, setChosen] = useState<string | null>(() => read(localStorage, LAST(userId)));
  const [confirmed, setConfirmed] = useState(() => read(sessionStorage, CONFIRMED(userId)) === '1');

  const active = viewers.find((v) => v.id === chosen) ?? viewers[0] ?? null;
  const pick = useCallback(
    (id: string) => {
      setChosen(id);
      setConfirmed(true);
      write(localStorage, LAST(userId), id);
      write(sessionStorage, CONFIRMED(userId), '1');
    },
    [userId],
  );
  const switchViewer = useCallback(() => {
    setConfirmed(false);
    write(sessionStorage, CONFIRMED(userId), null);
  }, [userId]);

  const value = useMemo(
    () => ({
      viewers,
      active,
      needsPick: !confirmed && viewers.length > 0,
      pick,
      switchViewer,
      loading: Boolean(userId) && isPending,
    }),
    [viewers, active, confirmed, pick, switchViewer, userId, isPending],
  );
  return <ViewerContext.Provider value={value}>{children}</ViewerContext.Provider>;
}
