import { createClient } from '@supabase/supabase-js';
import { parseManifest, type ParsedManifest } from '../src/features/addons/manifest.js';
import { errorResponse, json } from './_lib/http.js';

/** The part of the addons table this needs, so it can be tested without a database. */
export type AddonsDb = {
  list: () => Promise<{ id: string; manifest_url: string; manifest: unknown }[]>;
  update: (id: string, m: ParsedManifest) => Promise<void>;
};

export type RefreshResult = { checked: number; updated: string[]; failed: string[] };

/**
 * Reads each installed addon's manifest again and saves the ones that changed (a new version,
 * more catalogs, a new logo…). An addon that is down or answers badly is left as it is: one
 * broken addon never removes or disables another, nor itself.
 */
export async function refreshAddons(
  db: AddonsDb,
  get: typeof fetch = fetch,
): Promise<RefreshResult> {
  const result: RefreshResult = { checked: 0, updated: [], failed: [] };
  for (const addon of await db.list()) {
    result.checked++;
    try {
      const res = await get(addon.manifest_url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const parsed = parseManifest(await res.json());
      if (JSON.stringify(parsed.manifest) !== JSON.stringify(addon.manifest)) {
        await db.update(addon.id, parsed);
        result.updated.push(parsed.name);
      }
    } catch {
      result.failed.push(addon.manifest_url.replace(/^(https?:\/\/[^/]+).*/, '$1'));
    }
  }
  return result;
}

/**
 * Called once a day by Vercel (see `crons` in vercel.json), which sends `CRON_SECRET` along.
 * The table is only writable by admins, so this needs the server key (never sent to the browser).
 */
export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret || !url || !key) return errorResponse(500, 'Not configured');
  if (request.headers.get('authorization') !== `Bearer ${secret}`)
    return errorResponse(401, 'Not allowed');

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const result = await refreshAddons({
    list: async () => {
      const { data, error } = await supabase.from('addons').select('id, manifest_url, manifest');
      if (error) throw error;
      return data;
    },
    update: async (id, m) => {
      const { error } = await supabase
        .from('addons')
        .update({
          addon_id: m.addon_id,
          name: m.name,
          version: m.version,
          description: m.description,
          logo: m.logo,
          types: m.types,
          resources: m.resources,
          catalogs: m.catalogs,
          manifest: m.manifest,
        })
        .eq('id', id);
      if (error) throw error;
    },
  });
  return json(result, { headers: { 'Cache-Control': 'no-store' } });
}
