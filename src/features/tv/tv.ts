/**
 * Live TV from the installed Stremio-style addons: every channel of every `tv` catalog, one card
 * for each channel with every version of it the addon lists (the sources to try, best first).
 */
import { addonGet, resourceUrl } from '@/features/addons/stremio';
import { useEffect, useState } from 'react';
import { logoCard } from './logos';
import { parseSports, qualityScore, type SportsItem } from '@/features/sports/sports';
import type { Addon } from '@/lib/database.types';

/** A channel: its name, its logo, and the addon's ids of every version of it. */
export type TvChannel = {
  key: string;
  name: string;
  poster: string | null;
  /** The wide picture of the channel, for a wide card. */
  banner: string | null;
  /** The logo the addon has for it, for when there is no picture. */
  logo: string | null;
  ids: string[];
};

/** A catalog of an addon, with its channels. */
export type TvShelf = { id: string; name: string; channels: TvChannel[] };

/** Channels come 100 to a page; this many pages are read from one catalog at most. */
const PAGES = 30;

const tvCatalogs = (addon: Addon) =>
  addon.catalogs.filter((c) => c.type === 'tv' && !c.extraRequired);

/** The addons that list live channels. */
export const tvAddons = (addons: Addon[]): Addon[] => addons.filter((a) => tvCatalogs(a).length);

/**
 * `[HD]`, `(HD)`, `(BACKUP)`: another copy of the same channel. A number is not: `Nickelodeon (1)`
 * and `(2)` are two feeds of the addon, which may differ in language, so each keeps its card.
 */
const COPY = /\[[^\]]*\]|\(\s*(hd|fhd|sd|4k|uhd|hevc|backup)\s*\)/gi;

const QUALITY = /\b(4k|uhd|fhd|hd|hq|sd|hevc|h265|h264|1080p?|720p?|576p?|480p?)\b/gi;

/**
 * What makes two entries the same channel: the name without the quality and the copy number
 * (`[HD]`, `(1)`). Anything else in the name stays: `Sport TV 1` is not `Sport TV 2`, and
 * `CNN (US)` is not `CNN (UK)`.
 */
export function channelKey(name: string): string {
  return name
    .replace(COPY, ' ')
    .replace(QUALITY, ' ')
    .replace(/[\s:|\-–]+/g, ' ')
    .trim()
    .toLowerCase();
}

/** The name to show: as the addon writes it, without the quality and the copy number. */
const titleOf = (name: string) =>
  name
    .replace(COPY, ' ')
    .replace(QUALITY, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s:|\-–]+|[\s:|\-–]+$/g, '')
    .trim();

/**
 * A picture of the channel itself. The addon fills what it has none for with its own generic
 * cover (the TvVoo logo) or with the name written by a placeholder service: neither is the
 * channel's, and the card is made of its logo instead.
 */
const isPicture = (url: string | null | undefined): url is string =>
  Boolean(url) && !/\/tvvoo\.png(\?|$)|placehold\.co/i.test(url!);

/** The versions of one channel gathered into one card, the best picture first. */
export function groupChannels(items: SportsItem[], canPlayHevc: boolean): TvChannel[] {
  const groups = new Map<string, SportsItem[]>();
  for (const item of items) {
    const key = channelKey(item.name) || item.name.toLowerCase();
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups]
    .map(([key, versions]) => {
      // The channel's own feeds first, its backups after them.
      const rank = (i: SportsItem) =>
        qualityScore(i.name, canPlayHevc) - (/\(\s*backup\s*\)/i.test(i.name) ? 1000 : 0);
      const best = [...versions].sort((a, b) => rank(b) - rank(a));
      return {
        key,
        name: titleOf(best[0]!.name) || best[0]!.name,
        poster: best.find((v) => isPicture(v.poster))?.poster ?? null,
        banner: best.find((v) => isPicture(v.banner))?.banner ?? null,
        logo: best.find((v) => v.logo)?.logo ?? null,
        ids: best.map((v) => v.id),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}

/** Every page of a catalog, until one brings nothing new. */
async function fetchCatalog(addon: Addon, id: string, signal?: AbortSignal) {
  const found = new Map<string, SportsItem>();
  for (let page = 0; page < PAGES; page++) {
    const url = resourceUrl(addon.manifest_url, 'catalog', 'tv', id, { skip: page * 100 || null });
    const items = parseSports(await addonGet(url, signal, 30_000));
    const before = found.size;
    for (const item of items) found.set(item.id, item);
    if (items.length < 100 || found.size === before) break;
  }
  return [...found.values()];
}

/**
 * All the channels of these addons, a shelf for each catalog. A channel stays in the first
 * catalog that lists it; a catalog that fails doesn't take the others with it.
 */
export async function fetchChannels(
  addons: Addon[],
  canPlayHevc: boolean,
  signal?: AbortSignal,
): Promise<TvShelf[]> {
  const catalogs = addons.flatMap((addon) =>
    tvCatalogs(addon).map((c) => ({ addon, id: c.id, name: c.name ?? c.id })),
  );
  const replies = await Promise.allSettled(
    catalogs.map((c) => fetchCatalog(c.addon, c.id, signal)),
  );
  if (catalogs.length && replies.every((r) => r.status === 'rejected'))
    throw new Error('No catalog answered');
  const seen = new Set<string>();
  return catalogs.flatMap((c, i): TvShelf[] => {
    const reply = replies[i]!;
    if (reply.status !== 'fulfilled') return [];
    const fresh = reply.value.filter((m) => !seen.has(m.id) && Boolean(seen.add(m.id)));
    const channels = groupChannels(fresh, canPlayHevc);
    return channels.length ? [{ id: `${c.addon.id}:${c.id}`, name: c.name, channels }] : [];
  });
}

/** A card made of the logo, for each channel that has no picture of its own (found one by one). */
export function useLogoCards(channels: TvChannel[]): Record<string, string> {
  const [cards, setCards] = useState<Record<string, string>>({});
  const missing = channels.filter((c) => !c.banner && !c.poster);
  const key = missing.map((c) => c.key).join('|');
  useEffect(() => {
    let live = true;
    for (const c of missing)
      void logoCard(c.name, c.logo).then((card) => {
        if (live && card) setCards((old) => ({ ...old, [c.key]: card }));
      });
    return () => {
      live = false;
    };
    // `key` stands for the list of those missing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return cards;
}
