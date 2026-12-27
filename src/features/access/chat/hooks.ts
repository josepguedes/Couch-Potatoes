import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useMyProfile, profileKeys } from '@/features/profiles/hooks';
import type { AccessMessage } from '@/lib/database.types';
import { deleteChat, fetchMessages, sendMessage } from './api';
import { unreadCount } from './unread';

/** How often an open chat asks for news while the page is in front, and how often to look for one. */
const EVERY = 5000;
const IDLE = 30_000;

const NONE: AccessMessage[] = [];

/** My own chat with the owner. Empty unless the owner wrote to me. */
export function useMyAccessChat() {
  const queryClient = useQueryClient();
  const { data: profile } = useMyProfile();
  const reachable = !!profile && profile.role !== 'owner' && profile.role !== 'banned';
  const id = profile?.id;
  const { data, isPending } = useQuery({
    queryKey: ['access-chat', id],
    queryFn: () => fetchMessages(id),
    enabled: reachable,
    staleTime: 0,
    refetchInterval: (query) => (query.state.data?.length ? EVERY : IDLE),
  });
  const messages = (reachable && data) || NONE;

  // The chat vanishing may mean a request was answered: read the account again.
  const had = useRef(false);
  useEffect(() => {
    if (had.current && messages.length === 0) {
      void queryClient.invalidateQueries({ queryKey: profileKeys.all });
    }
    had.current = messages.length > 0;
  }, [messages.length, queryClient]);

  return { userId: id, messages, loading: reachable && isPending };
}

/** Every open chat, for the owner's back office. */
export function useAccessChats() {
  const { data: profile } = useMyProfile();
  const { data } = useQuery({
    enabled: profile?.role === 'owner',
    // Under 'admin', so a decision refreshes it with the rest of the back office.
    queryKey: ['admin', 'access-chat'],
    queryFn: () => fetchMessages(),
    staleTime: 0,
    refetchInterval: EVERY,
  });
  return data ?? NONE;
}

export function useSendAccessMessage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: sendMessage,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['access-chat'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'access-chat'] }),
      ]),
  });
}

export function useDeleteChat() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteChat,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'access-chat'] }),
  });
}

const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};
const seenKey = (userId: string) => `cp-access-chat-seen:${userId}`;
const readSeen = (userId: string) => Number(localStorage.getItem(seenKey(userId)) ?? 0);

export function markSeen(userId: string, id: number) {
  if (id <= readSeen(userId)) return;
  localStorage.setItem(seenKey(userId), String(id));
  listeners.forEach((l) => l());
}

export function useUnread(userId: string, messages: AccessMessage[], iAmAdmin: boolean): number {
  const seen = useSyncExternalStore(subscribe, () => readSeen(userId));
  return unreadCount(messages, iAmAdmin, seen);
}

/** For the places that only need to know whether there is a chat and something new in it. */
export function useMyUnread() {
  const { userId, messages } = useMyAccessChat();
  const unread = useUnread(userId ?? '', messages, false);
  return { hasChat: messages.length > 0, unread };
}
