import type { Viewer } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';
import type { AvatarId } from './avatars';

export const MAX_VIEWERS = 4;

export async function fetchViewers(): Promise<Viewer[]> {
  const { data, error } = await supabase
    .from('viewers')
    .select('*')
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data;
}

export async function createViewer(name: string): Promise<Viewer> {
  const { data, error } = await supabase
    .from('viewers')
    .insert({ name: name.trim() })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function renameViewer(id: string, name: string): Promise<void> {
  const { error } = await supabase.from('viewers').update({ name: name.trim() }).eq('id', id);
  if (error) throw error;
}

/** Kept in the account's own metadata, next to its name. */
export async function saveViewerAvatars(avatars: Record<string, AvatarId>): Promise<void> {
  const { error } = await supabase.auth.updateUser({ data: { viewer_avatars: avatars } });
  if (error) throw error;
}

export async function deleteViewer(id: string): Promise<void> {
  const { error } = await supabase.from('viewers').delete().eq('id', id);
  if (error) throw error;
}
