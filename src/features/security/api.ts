import type { BannedIp } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export async function fetchBannedIps(): Promise<BannedIp[]> {
  const { data, error } = await supabase
    .from('banned_ips')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

export async function banIp(address: string): Promise<void> {
  const { error } = await supabase.rpc('owner_ban_ip', { address });
  if (error) throw error;
}

/** Every address an account has signed in from; says how many were added. */
export async function banUserIps(target: string): Promise<number> {
  const { data, error } = await supabase.rpc('owner_ban_user_ips', { target });
  if (error) throw error;
  return data;
}

export async function unbanIp(ip: string): Promise<void> {
  const { error } = await supabase.from('banned_ips').delete().eq('ip', ip);
  if (error) throw error;
}

/** The blocked addresses, in the cache of queries. */
export const BANNED_IPS = ['admin', 'banned-ips'] as const;
