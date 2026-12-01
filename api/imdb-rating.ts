import { cdnCache, errorResponse, json } from './_lib/http.js';

const DAY = 24 * 3600;

/**
 * GET /api/imdb-rating?id=tt0111161
 * The IMDb score and vote count, through OMDb (https://www.omdbapi.com, free key). TMDB doesn't
 * carry IMDb ratings. The key stays on the server; answers are cached at the edge for a day.
 */
export async function GET(request: Request): Promise<Response> {
  const key = process.env.OMDB_API_KEY;
  if (!key) return errorResponse(501, 'IMDb ratings are not configured');

  const id = new URL(request.url).searchParams.get('id') ?? '';
  if (!/^tt\d{5,10}$/.test(id)) return errorResponse(400, 'Bad id');

  let upstream: Response;
  try {
    upstream = await fetch(`https://www.omdbapi.com/?apikey=${encodeURIComponent(key)}&i=${id}`, {
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    return errorResponse(502, 'OMDb unreachable');
  }
  if (!upstream.ok) return errorResponse(502, 'OMDb error');

  const data = (await upstream.json()) as { imdbRating?: string; imdbVotes?: string };
  const rating = Number(data.imdbRating);
  if (!Number.isFinite(rating) || rating <= 0) {
    return json({ rating: null, votes: null }, { headers: { 'Cache-Control': cdnCache(DAY) } });
  }
  const votes = Number((data.imdbVotes ?? '').replace(/,/g, ''));
  return json(
    { rating, votes: Number.isFinite(votes) ? votes : null },
    { headers: { 'Cache-Control': cdnCache(DAY, DAY * 7) } },
  );
}
