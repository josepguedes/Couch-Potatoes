/**
 * Torrentio keeps its settings in the install URL
 * (`https://torrentio.strem.fun/sort=seeders|qualityfilter=cam,scr/manifest.json`), so a
 * stricter, safer-to-play configuration can be asked for without touching what the family
 * saved: their debrid key, providers and language stay as they are.
 */
import type { Addon } from '@/lib/database.types';

/**
 * Releases to leave out when asking for "plays without trouble" sources:
 *  - cam / screener / unknown: bad picture or sound, often out of sync;
 *  - BluRay remux: DTS / TrueHD audio no browser decodes, and enormous bitrates;
 *  - HDR / Dolby Vision: washed-out colours on most screens and browsers.
 */
export const SAFE_QUALITY_FILTER = [
  'brremux',
  'hdrall',
  'dolbyvision',
  'dolbyvisioncombo',
  'scr',
  'cam',
  'unknown',
];

export const isTorrentio = (a: Pick<Addon, 'manifest_url' | 'manifest'>): boolean =>
  /(^|\.)torrentio\./i.test(hostOf(a.manifest_url)) ||
  String((a.manifest as { id?: unknown })?.id ?? '').includes('torrentio');

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

/** `a=1|b=2` → pairs, keeping order and any value (debrid keys included) untouched. */
function parseConfig(segment: string): [string, string][] {
  return segment
    .split('|')
    .filter(Boolean)
    .map((part) => {
      const i = part.indexOf('=');
      return i < 0 ? [part, ''] : [part.slice(0, i), part.slice(i + 1)];
    });
}

/**
 * The manifest URL with the settings that make playback dependable: most-seeded first,
 * and the troublesome releases filtered out (added to whatever the viewer filtered).
 * Returns the same URL when it can't be read as a Torrentio install link.
 */
export function strictTorrentioUrl(manifestUrl: string): string {
  let url: URL;
  try {
    url = new URL(manifestUrl);
  } catch {
    return manifestUrl;
  }
  const m = /^(.*\/)manifest\.json$/.exec(url.pathname);
  if (!m) return manifestUrl;
  const dirs = m[1]!.split('/').filter(Boolean);
  // The settings are the one path segment holding `key=value` pairs (none: defaults).
  const at = dirs.findIndex((d) => d.includes('='));
  const config = at >= 0 ? parseConfig(decodeURIComponent(dirs[at]!)) : [];

  const filter = config.find(([k]) => k === 'qualityfilter');
  const merged = [
    ...new Set([...(filter?.[1] ?? '').split(',').filter(Boolean), ...SAFE_QUALITY_FILTER]),
  ].join(',');
  const next = config.filter(([k]) => k !== 'sort' && k !== 'qualityfilter');
  next.unshift(['sort', 'seeders'], ['qualityfilter', merged]);

  const segment = next.map(([k, v]) => (v ? `${k}=${v}` : k)).join('|');
  if (at >= 0) dirs[at] = segment;
  else dirs.push(segment);
  url.pathname = `/${dirs.join('/')}/manifest.json`;
  return url.toString();
}
