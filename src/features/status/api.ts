import type { Platform, PlatformState, PlatformStatus } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export async function fetchStatuses(): Promise<PlatformStatus[]> {
  const { data, error } = await supabase.from('platform_status').select('*');
  // The migration isn't applied yet: everything counts as working, which is what people see.
  if (error && (error.code === 'PGRST205' || error.code === '42P01')) return [];
  if (error) throw error;
  return data;
}

export async function updateStatus(id: Platform, status: PlatformState): Promise<void> {
  const { error } = await supabase.from('platform_status').update({ status }).eq('id', id);
  if (error) throw error;
}
