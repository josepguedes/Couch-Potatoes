import type { Database, Profile } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';
import { resizeAvatar } from './resizeAvatar';

export type ProfileUpdate = Database['public']['Tables']['profiles']['Update'];

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

export async function fetchProfile(id: string): Promise<Profile> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', id).single();
  if (error) throw error;
  return data;
}

export async function fetchFamily(): Promise<Profile[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .order('display_name', { ascending: true });
  if (error) throw error;
  return data;
}

export async function updateProfile(id: string, patch: ProfileUpdate): Promise<Profile> {
  const { data, error } = await supabase
    .from('profiles')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

const ALL_AVATAR_FILES = (userId: string) =>
  Object.values(EXT).map((ext) => `${userId}/avatar.${ext}`);

/** Resize to a 256px square, upload to avatars/{uid}/avatar.{ext}, return a cache-busted URL. */
export async function uploadAvatar(userId: string, file: File): Promise<string> {
  const blob = await resizeAvatar(file);
  const ext = EXT[blob.type] ?? 'jpg';
  const path = `${userId}/avatar.${ext}`;
  const bucket = supabase.storage.from('avatars');
  const { error } = await bucket.upload(path, blob, {
    upsert: true,
    contentType: blob.type || 'image/jpeg',
    cacheControl: '3600',
  });
  if (error) throw error;
  // Remove avatars left over in other formats (ignore failures; they're just orphans).
  const others = ALL_AVATAR_FILES(userId).filter((p) => p !== path);
  void bucket.remove(others);
  return `${bucket.getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
}

export async function deleteAvatar(userId: string): Promise<void> {
  const { error } = await supabase.storage.from('avatars').remove(ALL_AVATAR_FILES(userId));
  if (error) throw error;
}
