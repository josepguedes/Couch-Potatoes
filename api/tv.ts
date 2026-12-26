import { errorResponse, json } from './_lib/http.js';

/**
 * Where the television page (public/tv.html) finds the live connection. Both values are public:
 * the website carries them too, but that page is a plain file, outside the build.
 */
export function GET(): Response {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) return errorResponse(500, 'Supabase is not configured');
  return json({ url, key }, { headers: { 'Cache-Control': 'no-store' } });
}
