import { notify } from '@/features/admin/api';
import type { AccessMessage } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export const MAX_MESSAGE = 1000;

/** One person's chat, or (the owner only, the database decides) everyone's. */
export async function fetchMessages(userId?: string): Promise<AccessMessage[]> {
  let query = supabase.from('access_messages').select('*').order('id');
  if (userId) query = query.eq('user_id', userId);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

/** `announce` also emails the person; `emailed` is false only when that email didn't go out. */
export async function sendMessage({
  announce,
  ...message
}: Pick<AccessMessage, 'user_id' | 'from_admin' | 'body'> & {
  announce?: boolean;
}): Promise<{ emailed: boolean }> {
  const { error } = await supabase.from('access_messages').insert(message);
  if (error) throw error;
  if (!announce) return { emailed: true };
  // The message is already there: a failed email is reported, not an error.
  return notify(message.user_id, 'contact').catch(() => ({ emailed: false }));
}

export async function deleteChat(userId: string): Promise<void> {
  const { error } = await supabase.from('access_messages').delete().eq('user_id', userId);
  if (error) throw error;
}
