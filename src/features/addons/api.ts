import type { Addon } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';
import type { ParsedManifest } from './manifest';

/** RLS returns every addon to admins and only enabled ones to members. */
export async function fetchAddons(): Promise<Addon[]> {
  const { data, error } = await supabase
    .from('addons')
    .select('*')
    .order('position')
    .order('created_at');
  if (error) throw error;
  return data;
}

function columns(m: ParsedManifest) {
  return {
    addon_id: m.addon_id,
    name: m.name,
    version: m.version,
    description: m.description,
    logo: m.logo,
    types: m.types,
    resources: m.resources,
    catalogs: m.catalogs,
    manifest: m.manifest,
  };
}

export async function installAddon(
  manifestUrl: string,
  m: ParsedManifest,
  position: number,
): Promise<void> {
  const { error } = await supabase
    .from('addons')
    .insert({ manifest_url: manifestUrl, position, ...columns(m) });
  if (error) throw error;
}

/** Saves what the addon says about itself now. */
export async function updateAddon(id: string, m: ParsedManifest): Promise<void> {
  const { error } = await supabase.from('addons').update(columns(m)).eq('id', id);
  if (error) throw error;
}

export async function setAddonEnabled(id: string, enabled: boolean): Promise<void> {
  const { error } = await supabase.from('addons').update({ enabled }).eq('id', id);
  if (error) throw error;
}

export async function reorderAddons(ids: string[]): Promise<void> {
  const { error } = await supabase.rpc('admin_reorder_addons', { ids });
  if (error) throw error;
}

export async function removeAddon(id: string): Promise<void> {
  const { error } = await supabase.from('addons').delete().eq('id', id);
  if (error) throw error;
}
