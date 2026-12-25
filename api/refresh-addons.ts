import { createClient } from '@supabase/supabase-js';
import { refreshAddons } from '../src/features/addons/refresh.js';
import { errorResponse, json } from './_lib/http.js';

/**
 * Called twice a day by Vercel (see `crons` in vercel.json), which sends `CRON_SECRET` along.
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
