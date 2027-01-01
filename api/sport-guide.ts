import { cdnCache, errorResponse, json } from './_lib/http.js';

/**
 * What Sport TV is broadcasting live, by channel, read from the programme guide of its own site
 * (the page loads it from this same public address; a browser can't ask for it from here, as it
 * sends no CORS header). Replays, magazines and summaries are left out: only live broadcasts.
 */
const GUIDE = 'https://www.sporttv.pt/api/channels/epg';
/** The channels of the guide: Sport TV+, 1 to 7. */
const CHANNELS = [7133, 727, 728, 729, 5406, 5422, 7577, 7600];
const HOUR = 3_600_000;

export type SportGuideEntry = {
  /** `1` to `7`, or `+`. */
  channel: string;
  title: string;
  start: number;
  end: number;
  /** The sport, as the guide names it (`HOQUEI NO GELO`), when it does. */
  sport?: string;
  /** The competition (`NHL - HOQUEI NO GELO`). */
  league?: string;
  image?: string;
};

/** The guide counts days by the clock of Portugal. */
const lisbon = (t: number) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Lisbon',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(t)
      .map((x) => [x.type, x.value]),
  );
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
};

export function parseGuide(data: unknown): SportGuideEntry[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((e): SportGuideEntry[] => {
    const o = (e ?? {}) as Record<string, unknown>;
    const channel = /(\d|\+)\s*$/.exec(
      String((o.canal as { nome?: unknown } | undefined)?.nome),
    )?.[1];
    const start = Number(o.data);
    const end = start + Number(o.duracao);
    if (o.tipoEmissao !== 'DIRETO' || !channel || typeof o.descricao !== 'string') return [];
    const name = (v: unknown, key: string) => {
      const x = (v as Record<string, unknown> | undefined)?.[key];
      return typeof x === 'string' && x.trim() ? x.trim() : undefined;
    };
    const image =
      typeof o.imagem === 'string' && /^https:\/\//.test(o.imagem) ? o.imagem : undefined;
    return end > start
      ? [
          {
            channel,
            title: o.descricao.trim(),
            start,
            end,
            sport: name(o.modalidade, 'nomeModalidade'),
            league: name(o.agregador2, 'nome'),
            image,
          },
        ]
      : [];
  });
}

export async function GET(): Promise<Response> {
  const now = Date.now();
  const url = new URL(GUIDE);
  url.searchParams.set('dataInicio', lisbon(now - 6 * HOUR));
  url.searchParams.set('dataFim', lisbon(now + 30 * HOUR));
  url.searchParams.set('idCanal', CHANNELS.join(','));
  url.searchParams.set('numeroRegistos', '6000');
  url.searchParams.set('tipoMedia', 'thumbnail');
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(8_000),
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; CouchPotatoes/1.0)',
      },
    });
    if (!res.ok) return errorResponse(502, 'The guide did not answer');
    return json(
      { entries: parseGuide(await res.json()) },
      { headers: { 'Cache-Control': cdnCache(300, 900) } },
    );
  } catch {
    return errorResponse(502, 'The guide did not answer');
  }
}
