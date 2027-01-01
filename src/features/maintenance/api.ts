import type { SectionId, SectionState, SectionStatus } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export type SectionStates = Partial<Record<SectionId, SectionState>>;

/**
 * What state each section is in. A table that is not there yet, or one that cannot be read, is
 * no reason to shut anyone out: everything is then open.
 */
export async function fetchSectionStates(): Promise<SectionStates> {
  const { data, error } = await supabase.from('section_status').select('id, status');
  if (error || !data) return {};
  return Object.fromEntries(
    (data as Pick<SectionStatus, 'id' | 'status'>[]).map((r) => [r.id, r.status]),
  );
}

export async function setSectionState(id: SectionId, status: SectionState): Promise<void> {
  const { error } = await supabase.from('section_status').update({ status }).eq('id', id);
  if (error) throw error;
}
