import { useQuery } from '@tanstack/react-query';
import type { MessageKey } from '@/i18n/en';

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
export type ServiceReport = { checkedAt: number; services: ServiceCheck[]; history: DayLine[] };

export const DAYS = 90;

async function fetchReport(signal?: AbortSignal): Promise<ServiceReport> {
  const res = await fetch('/api/status', { signal });
  if (!res.ok) throw new Error(`Status failed (${res.status})`);
  return (await res.json()) as ServiceReport;
}

/** How the services are doing, asked again every half minute. */
export function useServiceReport() {
  return useQuery({
    queryKey: ['service-status'],
    queryFn: ({ signal }) => fetchReport(signal),
    staleTime: 15_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    retry: 1,
  });
}

/** Round trip from this device to the site, in ms (the median of a few small requests). */
export async function pingSite(tries = 3): Promise<number | null> {
  const times: number[] = [];
  for (let i = 0; i < tries; i++) {
    const start = performance.now();
    try {
      const res = await fetch(`/api/health?ping=${Date.now()}-${i}`, { cache: 'no-store' });
      if (res.ok) times.push(performance.now() - start);
    } catch {
      /* one that fails is left out */
    }
  }
  if (!times.length) return null;
  times.sort((a, b) => a - b);
  return Math.round(times[Math.floor(times.length / 2)]!);
}

export const SERVICE_LABEL: Record<ServiceId, MessageKey> = {
  api: 'status.service.api',
  database: 'status.service.database',
  catalogue: 'status.service.catalogue',
  sources: 'status.service.sources',
  debrid: 'status.service.debrid',
  subtitles: 'status.service.subtitles',
  guides: 'status.service.guides',
};
export const SERVICE_ABOUT: Record<ServiceId, MessageKey> = {
  api: 'status.service.api.about',
  database: 'status.service.database.about',
  catalogue: 'status.service.catalogue.about',
  sources: 'status.service.sources.about',
  debrid: 'status.service.debrid.about',
  subtitles: 'status.service.subtitles.about',
  guides: 'status.service.guides.about',
};

export type Bar = {
  day: string;
  level: 'up' | 'wobble' | 'down' | 'none';
  checks: number;
  failures: number;
};

/** The last `DAYS` days of one service, oldest first; a day with no sample is `none`. */
export function barsOf(history: DayLine[], service: ServiceId, today = new Date()): Bar[] {
  const byDay = new Map(history.filter((h) => h.service === service).map((h) => [h.day, h]));
  return Array.from({ length: DAYS }, (_, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() - (DAYS - 1 - i));
    const day = d.toLocaleDateString('en-CA', { timeZone: 'Europe/Lisbon' });
    const line = byDay.get(day);
    if (!line || !line.checks) return { day, level: 'none', checks: 0, failures: 0 };
    const share = line.failures / line.checks;
    const level = line.failures === 0 ? 'up' : share < 0.05 ? 'wobble' : 'down';
    return { day, level, checks: line.checks, failures: line.failures };
  });
}

/** Share of samples that answered, over the days that have any; null with none at all. */
export function uptimeOf(bars: Bar[]): number | null {
  const checks = bars.reduce((n, b) => n + b.checks, 0);
  if (!checks) return null;
  const failures = bars.reduce((n, b) => n + b.failures, 0);
  return Math.floor(((checks - failures) / checks) * 1000) / 10;
}

export type Overall = 'ok' | 'partial' | 'major';

/** One word on how things are: all well, something is off, or most of it is down. */
export function overallOf(
  services: ServiceCheck[],
  platformsDown: number,
  platforms: number,
): Overall {
  const down = services.filter((s) => s.state === 'down').length;
  const off = services.filter((s) => s.state !== 'operational').length;
  if (platformsDown === platforms || (services.length > 0 && down * 2 >= services.length))
    return 'major';
  if (platformsDown > 0 || off > 0) return 'partial';
  return 'ok';
}
