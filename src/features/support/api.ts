import type { SupportRequest, SupportStatus, SupportTopic } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export const SUPPORT_TOPICS: SupportTopic[] = ['account', 'watching', 'subtitles', 'app', 'other'];

export type SupportInput = { name: string; email: string; topic: SupportTopic; message: string };

export async function sendSupportRequest(input: SupportInput): Promise<void> {
  const { error } = await supabase.from('support_requests').insert(input);
  if (error) throw error;
}

export async function fetchSupportRequests(): Promise<SupportRequest[]> {
  const { data, error } = await supabase
    .from('support_requests')
    .select('*')
    .order('status', { ascending: false }) // 'open' before 'done'
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

export async function setSupportStatus(id: number, status: SupportStatus): Promise<void> {
  const { error } = await supabase.from('support_requests').update({ status }).eq('id', id);
  if (error) throw error;
}

export async function deleteSupportRequest(id: number): Promise<void> {
  const { error } = await supabase.from('support_requests').delete().eq('id', id);
  if (error) throw error;
}
