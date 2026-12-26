/*
 * The people watching the same transmission: how many, and what they say to each other. Live
 * between the open apps (Supabase Realtime, as in online/live): nothing is saved, so whoever
 * arrives sees only what is said from then on.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';

export type Message = { id: string; name: string; text: string };

export const MAX_TEXT = 300;
const KEPT = 100;

/** A message as it arrived from someone else: nothing is taken on trust. */
export function readMessage(payload: unknown): Message | null {
  const { id, name, text } = (payload ?? {}) as Record<string, unknown>;
  if (typeof id !== 'string' || typeof name !== 'string' || typeof text !== 'string') return null;
  if (!text.trim()) return null;
  return { id, name: name.slice(0, 40), text: text.slice(0, MAX_TEXT) };
}

// The old connection is gone before a new one starts: both may have the same name.
let turn: Promise<unknown> = Promise.resolve();

export function useRoom(room: string, userId: string | undefined) {
  /** null while there is no connection. */
  const [count, setCount] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const sendRef = useRef<((m: Message) => void) | null>(null);

  useEffect(() => {
    if (!userId) return;
    let stopped = false;
    let leave = async () => {};
    turn = turn.then(() => {
      if (stopped) return;
      const channel = supabase.channel(`sport:${room}`, {
        config: { presence: { key: userId }, broadcast: { self: true } },
      });
      channel
        .on('presence', { event: 'sync' }, () =>
          setCount(Object.keys(channel.presenceState()).length),
        )
        .on('broadcast', { event: 'message' }, ({ payload }) => {
          const message = readMessage(payload);
          if (message) setMessages((all) => [...all, message].slice(-KEPT));
        })
        .subscribe((status) => {
          if (stopped) return;
          if (status !== 'SUBSCRIBED') {
            sendRef.current = null;
            return setCount(null);
          }
          sendRef.current = (payload) =>
            void channel.send({ type: 'broadcast', event: 'message', payload }).catch(() => {});
          void channel.track({}).catch(() => {});
        });
      leave = async () => {
        sendRef.current = null;
        await supabase.removeChannel(channel);
      };
    });
    return () => {
      stopped = true;
      turn = turn.then(() => leave()).catch(() => {});
    };
  }, [room, userId]);

  /** False when it couldn't go (no connection): what was written is then kept. */
  const send = useCallback((name: string, text: string) => {
    const message = readMessage({ id: crypto.randomUUID(), name, text: text.trim() });
    if (!message || !sendRef.current) return false;
    sendRef.current(message);
    return true;
  }, []);

  return { count, messages, send };
}
