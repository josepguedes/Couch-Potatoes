import { json } from './_lib/http';

export function GET(): Response {
  return json(
    { ok: true, tmdbConfigured: Boolean(process.env.TMDB_READ_TOKEN) },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
