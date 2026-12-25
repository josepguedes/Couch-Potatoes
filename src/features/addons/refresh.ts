import { parseManifest, type ParsedManifest } from './manifest.js';

/** The part of the addons table this needs, so it can be tested without a database. */
export type AddonsDb = {
  list: () => Promise<{ id: string; manifest_url: string; manifest: unknown }[]>;
  update: (id: string, m: ParsedManifest) => Promise<void>;
};

export type RefreshResult = { checked: number; updated: string[]; failed: string[] };

/**
 * Reads each installed addon's manifest again and saves it: the ones that changed (a new version,
 * more catalogs, a new logo…) are in `updated`. The others are saved too, which leaves the time of
 * the check on them. An addon that is down or answers badly is left as it is: one broken addon
 * never removes or disables another, nor itself.
 */
export async function refreshAddons(
  db: AddonsDb,
  get: typeof fetch = (...args) => fetch(...args),
): Promise<RefreshResult> {
  const result: RefreshResult = { checked: 0, updated: [], failed: [] };
  for (const addon of await db.list()) {
    result.checked++;
    try {
      const res = await get(addon.manifest_url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const parsed = parseManifest(await res.json());
      await db.update(addon.id, parsed);
      if (JSON.stringify(parsed.manifest) !== JSON.stringify(addon.manifest))
        result.updated.push(parsed.name);
    } catch {
      result.failed.push(addon.manifest_url.replace(/^(https?:\/\/[^/]+).*/, '$1'));
    }
  }
  return result;
}
