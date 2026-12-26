import { useEffect, useSyncExternalStore } from 'react';
import { isMemberRole } from '@/features/admin/permissions';
import { useMyProfile } from '@/features/profiles/hooks';
import { inDesktopApp, inTvApp } from '@/lib/desktop';
import { onPhone } from '@/lib/phone';
import { supabase } from '@/lib/supabase';
import { peopleOnline, type Here, type Watching } from './online';

/*
 * Who has the app open and what they are watching, live between the open apps (Supabase
 * Realtime): nothing is saved, and closing the app is enough to be gone. Only the account's id
 * goes out, never the name or email: the back office is what knows whose it is.
 */
let watching: Watching | null = null;
let people: Record<string, Here[]> | null = null;
let send: (() => void) | null = null;
const listeners = new Set<() => void>();
const show = (next: typeof people) => {
  people = next;
  listeners.forEach((l) => l());
};

export function setWatching(next: Watching | null) {
  watching = next;
  send?.();
}

// The old connection is gone before a new one starts: both have the same name.
let turn: Promise<unknown> = Promise.resolve();

function goOnline(userId: string): () => void {
  const since = Date.now();
  let stopped = false;
  let leave = async () => {};
  turn = turn.then(() => {
    if (stopped) return;
    const channel = supabase.channel('online', { config: { presence: { key: userId } } });
    const tell = () =>
      void channel
        .track({
          place: inTvApp ? 'tv' : inDesktopApp ? 'app' : onPhone ? 'phone' : 'web',
          since,
          watching,
        } satisfies Here)
        .catch(() => {});
    channel
      .on('presence', { event: 'sync' }, () => show(peopleOnline(channel.presenceState())))
      // Also after the connection drops and comes back.
      .subscribe((status) => {
        if (stopped) return;
        send = status === 'SUBSCRIBED' ? tell : null;
        if (send) send();
        else show(null);
      });
    // A phone or a tab that was asleep says again where it is.
    const back = () => document.visibilityState === 'visible' && send?.();
    document.addEventListener('visibilitychange', back);
    leave = async () => {
      document.removeEventListener('visibilitychange', back);
      send = null;
      show(null);
      await supabase.removeChannel(channel);
    };
  });
  return () => {
    stopped = true;
    turn = turn.then(() => leave()).catch(() => {});
  };
}

/** Says this person is online, for as long as the app is open. */
export function OnlineShare() {
  const { data: profile } = useMyProfile();
  const id = isMemberRole(profile?.role) ? profile?.id : undefined;
  useEffect(() => (id ? goOnline(id) : undefined), [id]);
  return null;
}

/** Everyone online, by account; null while there is no connection. */
export function useOnline(): Record<string, Here[]> | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => people,
  );
}
