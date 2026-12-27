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

/** Accept, reject or ban, with an email to the person. `emailed` is false if it didn't go out. */
export async function decide(target: string, action: Decision): Promise<{ emailed: boolean }> {
  if (action === 'ban') await removeAvatar(target);
  return notify(target, action);
}

export async function notify(
  target: string,
  action: Decision | 'contact',
): Promise<{ emailed: boolean }> {
  const { data } = await supabase.auth.getSession();
  const response = await fetch('/api/notify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${data.session?.access_token ?? ''}`,
    },
    body: JSON.stringify({ action, userId: target }),
  });
  const body = (await response.json().catch(() => null)) as {
    emailed?: boolean;
    error?: string;
  } | null;
  if (!response.ok) throw new Error(body?.error ?? `HTTP ${response.status}`);
  return { emailed: body?.emailed ?? false };
}

export type Decision = 'accept' | 'reject' | 'ban';

/** Storage can't be cleaned from SQL, so the picture goes from here. Best effort. */
async function removeAvatar(target: string): Promise<void> {
  const files = ['jpg', 'png', 'webp', 'gif'].map((ext) => `${target}/avatar.${ext}`);
  await supabase.storage.from('avatars').remove(files);
}

/** Delete avatar files first (Storage can't be cleaned from SQL), then the account. */
export async function removeUser(target: string): Promise<void> {
  await removeAvatar(target);
  const { error } = await supabase.rpc('admin_remove_user', { target });
  if (error) throw error;
}
