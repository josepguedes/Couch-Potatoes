import type { AdminStats, AdminUser, AppRole } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export async function fetchUsers(): Promise<AdminUser[]> {
  const { data, error } = await supabase.rpc('admin_list_users');
  if (error) throw error;
  return data;
}

export async function fetchStats(): Promise<AdminStats> {
  const { data, error } = await supabase.rpc('admin_stats');
  if (error) throw error;
  return data;
}

export async function setRole(target: string, role: AppRole): Promise<void> {
  const { error } = await supabase.rpc('admin_set_role', { target, new_role: role });
  if (error) throw error;
}

/** Delete avatar files first (Storage can't be cleaned from SQL), then the account. */
export async function removeUser(target: string): Promise<void> {
  const files = ['jpg', 'png', 'webp', 'gif'].map((ext) => `${target}/avatar.${ext}`);
  await supabase.storage.from('avatars').remove(files); // best effort
  const { error } = await supabase.rpc('admin_remove_user', { target });
  if (error) throw error;
}
