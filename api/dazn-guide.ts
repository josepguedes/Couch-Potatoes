import { cdnCache, errorResponse, json } from './_lib/http.js';

/**
 * What DAZN has on in Portugal, from the schedule its own site and apps read (public, no key;
 * undocumented, so it can change). Football, basketball and the rest, each with who plays.
 */
const EPG = 'https://epg.discovery.indazn.com/eu/v3/Epg';
const DAY = 86_400_000;

export type DaznEntry = {
  title: string;
  /** The name of the competition, as DAZN writes it. */
  competition: string;
  /** DAZN's own name of the sport, in Portuguese. */
  sport: string;
  /** Empty when it is not two sides. */
  teams: string[];
  start: number;
  end: number;
  id: string;
  /** The banner DAZN made for the match: both crests on its colours. */
  image: string | null;
  /** Free to watch: the games DAZN carries for FIFA+, not for its own channels. */
  free: boolean;
  /** The crest of each side, when DAZN has one (its other pictures are cropped tiles). */
  logos: string[];
};

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

const PICTURES = 'https://image.discovery.indazn.com/ca/v2/ca/image';

/** A picture of DAZN's, by the id its schedule gives it, at this size. */
function picture(id: string, width: number, height: number): string {
  const url = new URL(PICTURES);
  url.search = new URLSearchParams({
    id,
    quality: '70',
    width: String(width),
    height: String(height),
    resizemode: '1',
  }).toString();
  return url.href;
}

/** DAZN's picture of an event, at the size of a banner. */
export function pictureOf(image: unknown): string | null {
  const id = str(obj(image).Id);
  return id ? picture(id, 1280, 720) : null;
}

/** The crest of a side: its `image-logo`. */
export function crestOf(side: unknown): string | null {
  const images = obj(side).Images;
  const logo = (Array.isArray(images) ? images : []).find(
    (i) => str(obj(i).ImageType) === 'image-logo' && str(obj(i).Id),
  );
  return logo ? picture(str(obj(logo).Id), 256, 256) : null;
}

export function parseDazn(data: unknown): DaznEntry[] {
  const tiles = obj(data).Tiles;
  if (!Array.isArray(tiles)) return [];
  return tiles.flatMap((t): DaznEntry[] => {
    const o = obj(t);
    const type = str(o.Type);
    const competition = str(obj(o.Competition).Title).trim();
    const start = Date.parse(str(o.Start));
    // The 3000-01-01 end of a channel that never stops is no end.
    const given = Date.parse(str(o.End));
    const end = given > start && given < start + DAY ? given : start + 3 * 3_600_000;
    if (!['Live', 'UpComing'].includes(type) || !Number.isFinite(start)) return [];
    if (!str(o.Title) || !competition || ['Live TV', 'Canais Lineares'].includes(competition))
      return [];
    const sides = (Array.isArray(o.Contestants) ? o.Contestants : []).map((c) =>
      str(obj(c).Title).trim(),
    );
    return [
      {
        id: str(o.EventId) || str(o.Id),
        title: str(o.Title).trim(),
        competition,
        sport: str(obj(o.Sport).Title).trim(),
        teams: sides.length === 2 && sides.every(Boolean) ? sides : [],
        start,
        end,
        image: pictureOf(o.Image),
        free: o.IsPlayForFree === true,
        logos:
          sides.length === 2 && sides.every(Boolean)
            ? (Array.isArray(o.Contestants) ? o.Contestants : []).flatMap((c) => crestOf(c) ?? [])
            : [],
      },
    ];
  });
}

export async function GET(): Promise<Response> {
  const now = Date.now();
  const days = [now - DAY, now].map((t) => new Date(t).toISOString().slice(0, 10));
  const replies = await Promise.allSettled(
    days.map(async (date) => {
      const url = new URL(EPG);
      url.search = new URLSearchParams({ country: 'pt', languageCode: 'pt', date }).toString();
      const res = await fetch(url, {
        signal: AbortSignal.timeout(8_000),
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error(`DAZN ${res.status}`);
      return parseDazn(await res.json());
    }),
  );
  if (replies.every((r) => r.status === 'rejected'))
    return errorResponse(502, 'DAZN did not answer');
  const all = replies.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
  const entries = [...new Map(all.map((e) => [e.id, e])).values()];
  return json({ entries }, { headers: { 'Cache-Control': cdnCache(300, 900) } });
}
