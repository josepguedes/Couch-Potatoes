import { createClient } from '@supabase/supabase-js';
import { cdnCache, json } from './_lib/http.js';

/**
 * How the services the site leans on are doing right now: each is asked for something small and
 * timed. The answers are also kept (a sample every few minutes, in `status_samples`) so the status
 * page can draw the last 90 days. A check never takes the page down: it says "down" and moves on.
 */
export type ServiceState = 'operational' | 'slow' | 'down';
export type ServiceId =
  'api' | 'database' | 'catalogue' | 'sources' | 'debrid' | 'subtitles' | 'guides';
export type ServiceCheck = { id: ServiceId; state: ServiceState; ms: number };
export type DayLine = {
  service: ServiceId;
  day: string;
  checks: number;
  failures: number;
  avg_ms: number;
};

/** Slower than this is "slow": it answers, but not as it should. */
export const SLOW_MS = 1500;
const TIMEOUT_MS = 6000;

type Probe = { url: string; init?: RequestInit };

/** What each service is asked. `null` when it isn't set up here (it is then left out). */
function probes(origin: string): Record<ServiceId, Probe[] | null> {
  const supabase = process.env.VITE_SUPABASE_URL;
  const anon = process.env.VITE_SUPABASE_ANON_KEY;
  const tmdb = process.env.TMDB_READ_TOKEN;
  const today = new Date().toISOString().slice(0, 10);
  return {
    api: [{ url: `${origin}/api/health` }],
    database:
      supabase && anon
        ? [
            {
              url: `${supabase}/rest/v1/platform_status?select=id&limit=1`,
              init: { headers: { apikey: anon } },
            },
          ]
        : null,
    catalogue: tmdb
      ? [
          {
            url: 'https://api.themoviedb.org/3/configuration',
            init: { headers: { Authorization: `Bearer ${tmdb}` } },
          },
        ]
      : null,
    sources: [{ url: 'https://torrentio.strem.fun/manifest.json' }],
    debrid: [{ url: 'https://api.torbox.app/' }],
    subtitles: [{ url: 'https://opensubtitles-v3.strem.io/manifest.json' }],
    guides: [
      { url: 'https://www.sporttv.pt/api/channels/epg' },
      {
        url: `https://epg.discovery.indazn.com/eu/v3/Epg?country=pt&languageCode=pt&date=${today}`,
      },
    ],
  };
}

async function time(probe: Probe): Promise<{ ok: boolean; ms: number }> {
  const start = Date.now();
  try {
    const res = await fetch(probe.url, {
      ...probe.init,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      redirect: 'follow',
    });
    // Anything that answered and isn't a server failure is a service that is up.
    return { ok: res.status < 500, ms: Date.now() - start };
  } catch {
    return { ok: false, ms: Date.now() - start };
  }
}

export const stateOf = (ok: boolean, ms: number): ServiceState =>
  !ok ? 'down' : ms > SLOW_MS ? 'slow' : 'operational';

export async function check(origin: string): Promise<ServiceCheck[]> {
  const set = probes(origin);
  const ids = (Object.keys(set) as ServiceId[]).filter((id) => set[id]);
  return Promise.all(
    ids.map(async (id): Promise<ServiceCheck> => {
      const results = await Promise.all(set[id]!.map(time));
      const ok = results.every((r) => r.ok);
      const ms = Math.max(...results.map((r) => r.ms));
      return { id, state: stateOf(ok, ms), ms };
    }),
  );
}

/** Keeps the checks and reads the history back; without the server key or the table, no history. */
async function history(checks: ServiceCheck[]): Promise<DayLine[]> {
  const url = process.env.VITE_SUPABASE_URL;
  const anon = process.env.VITE_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon) return [];
  try {
    if (service) {
      const admin = createClient(url, service, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      await Promise.all(
        checks.map((c) =>
          admin.rpc('status_record', {
            p_service: c.id,
            p_ok: c.state !== 'down',
            p_ms: c.ms,
          }),
        ),
      );
    }
    const reader = createClient(url, anon, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await reader.rpc('status_history');
    if (error || !Array.isArray(data)) return [];
    return data as DayLine[];
  } catch {
    return [];
  }
}

export async function GET(request: Request): Promise<Response> {
  // Asked on a developer's machine, the site's own address is the live one.
  const asked = new URL(request.url);
  const origin = /^(localhost|127\.0\.0\.1)$/.test(asked.hostname)
    ? 'https://couch-potatoes.vercel.app'
    : asked.origin;
  const services = await check(origin);
  return json(
    { checkedAt: Date.now(), services, history: await history(services) },
    // Fresh for a few seconds for everyone, so many open pages are one set of checks.
    { headers: { 'Cache-Control': cdnCache(20, 60) } },
  );
}
