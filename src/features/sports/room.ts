/*
 * The people watching the same transmission: how many, and what they say to each other. Live
 * between the open apps (Supabase Realtime): no message is saved, so whoever arrives sees only
 * what is said from then on. Speaking goes through the database (chat_say), which says who it
 * was and refuses whoever is silenced: see supabase/migrations/…_sport_chat.sql.
 */
import { useCallback, useEffect, useState } from 'react';
import { isAvatarId, type AvatarId } from '@/features/viewers/avatars';
import { supabase } from '@/lib/supabase';

export type Message = {
  id: string;
  /** The account that spoke. */
  user: string;
  name: string;
  text: string;
  role: 'owner' | 'admin' | null;
  avatar: AvatarId | null;
  photo: string | null;
};

/** Silenced until then; `until: null` is for good. */
export type Block = { until: string | null };

export const MAX_TEXT = 300;
const KEPT = 100;

/** A message as it arrived: nothing is taken on trust. */
export function readMessage(payload: unknown): Message | null {
  const p = (payload ?? {}) as Record<string, unknown>;
  const { id, user, name, text, role, avatar, photo } = p;
  if (typeof id !== 'string' || typeof user !== 'string') return null;
  if (typeof name !== 'string' || typeof text !== 'string' || !text.trim()) return null;
  return {
    id,
    user,
    name: name.slice(0, 40),
    text: text.slice(0, MAX_TEXT),
    role: role === 'owner' || role === 'admin' ? role : null,
    avatar: isAvatarId(avatar) ? avatar : null,
    photo: typeof photo === 'string' ? photo : null,
  };
}

/** Whether a silence still holds. */
export const holds = (block: Block | null, now = Date.now()) =>
  Boolean(block && (block.until === null || Date.parse(block.until) > now));

// The old connection is gone before a new one starts: both may have the same name.
let turn: Promise<unknown> = Promise.resolve();

export function useRoom(room: string, userId: string | undefined) {
  /** null while there is no connection. */
  const [count, setCount] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  /** My own silence, if any. */
  const [block, setBlock] = useState<Block | null>(null);

  const readBlock = useCallback(async () => {
    const { data } = await supabase.rpc('chat_my_block');
    setBlock(data?.[0] ?? null);
  }, []);

  useEffect(() => {
    if (!userId) return;
    let stopped = false;
    let leave = async () => {};
    void supabase.rpc('chat_my_block').then(({ data }) => {
      if (!stopped) setBlock(data?.[0] ?? null);
    });
    turn = turn.then(() => {
      if (stopped) return;
      const channel = supabase.channel(`sport:${room}`, {
        config: { private: true, presence: { key: userId } },
      });
      channel
        .on('presence', { event: 'sync' }, () =>
          setCount(Object.keys(channel.presenceState()).length),
        )
        .on('broadcast', { event: 'message' }, ({ payload }) => {
          const message = readMessage(payload);
          if (message) setMessages((all) => [...all, message].slice(-KEPT));
        })
        .on('broadcast', { event: 'blocked' }, ({ payload }) => {
          const { user, until } = payload as { user: string; until: string | null };
          if (user === userId) setBlock({ until });
          if (until === null) setMessages((all) => all.filter((m) => m.user !== user));
        })
        .on('broadcast', { event: 'unblocked' }, ({ payload }) => {
          if ((payload as { user: string }).user === userId) setBlock(null);
        })
        .subscribe((status) => {
          if (stopped) return;
          if (status !== 'SUBSCRIBED') return setCount(null);
          void channel.track({}).catch(() => {});
        });
      leave = async () => {
        await supabase.removeChannel(channel);
      };
    });
    return () => {
      stopped = true;
      turn = turn.then(() => leave()).catch(() => {});
    };
  }, [room, userId]);

  // A silence ends by itself.
  useEffect(() => {
    if (!block?.until) return;
    const timer = setTimeout(() => setBlock(null), Date.parse(block.until) - Date.now());
    return () => clearTimeout(timer);
  }, [block]);

  /** False when it couldn't go: what was written is then kept. */
  const send = useCallback(
    async (text: string, viewer: string | undefined) => {
      const { error } = await supabase.rpc('chat_say', { room, body: text.trim(), viewer });
      // Silenced from another room: find out until when.
      if (error?.message === 'chat_blocked') void readBlock();
      return !error;
    },
    [room, readBlock],
  );

  return { count, messages, send, block: holds(block) ? block : null };
}
