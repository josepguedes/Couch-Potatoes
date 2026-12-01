import type { SiteTheme, ThemeMode } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export async function fetchThemes(): Promise<SiteTheme[]> {
  const { data, error } = await supabase.from('site_themes').select('*').order('id');
  // The migration isn't applied yet: no themes to read, which is not an error for the site
  // (it falls back to the calendar) and is explained in the back office.
  if (error && (error.code === 'PGRST205' || error.code === '42P01')) return [];
  if (error) throw error;
  return data;
}

export async function updateTheme(
  id: string,
  change: { mode?: ThemeMode; snow?: boolean },
): Promise<void> {
  const { error } = await supabase.from('site_themes').update(change).eq('id', id);
  if (error) throw error;
}
