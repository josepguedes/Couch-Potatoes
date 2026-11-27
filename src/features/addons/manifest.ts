/**
 * Stremio-style addon manifests: URL normalisation, fetching and validation.
 * Spec: https://github.com/Stremio/stremio-addon-sdk/blob/master/docs/api/responses/manifest.md
 */

/** `extraRequired`: the catalog needs input (e.g. a search query) so it can't be listed as-is. */
export type AddonCatalog = {
  type: string;
  id: string;
  name: string | null;
  extraRequired?: boolean;
};

export type ParsedManifest = {
  addon_id: string;
  name: string;
  version: string;
  description: string | null;
  logo: string | null;
  types: string[];
  resources: string[];
  catalogs: AddonCatalog[];
  configurationRequired: boolean;
  manifest: Record<string, unknown>;
};

export class ManifestError extends Error {
  constructor(
    readonly code: 'invalidUrl' | 'unreachable' | 'notJson' | 'invalidManifest',
    detail?: string,
  ) {
    super(detail ?? code);
    this.name = 'ManifestError';
  }
}

/**
 * Accepts what people paste: `stremio://host/manifest.json`, an https URL, or the
 * addon's base URL without `/manifest.json`. Returns a canonical https(s) URL.
 */
export function normalizeManifestUrl(input: string): string {
  let raw = input.trim();
  if (!raw) throw new ManifestError('invalidUrl');
  if (raw.startsWith('stremio://')) raw = `https://${raw.slice('stremio://'.length)}`;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) raw = `https://${raw}`;

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ManifestError('invalidUrl');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new ManifestError('invalidUrl');
  if (!url.hostname.includes('.') && url.hostname !== 'localhost') {
    throw new ManifestError('invalidUrl');
  }

  if (!url.pathname.endsWith('/manifest.json')) {
    url.pathname = `${url.pathname.replace(/\/+$/, '')}/manifest.json`;
  }
  url.hash = '';
  return url.toString();
}

const isStr = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
const httpUrl = (v: unknown): string | null =>
  isStr(v) && /^https?:\/\//i.test(v) && v.length <= 2000 ? v : null;

export function parseManifest(data: unknown): ParsedManifest {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new ManifestError('invalidManifest', 'not an object');
  }
  const m = data as Record<string, unknown>;

  for (const field of ['id', 'name', 'version'] as const) {
    if (!isStr(m[field])) throw new ManifestError('invalidManifest', `missing "${field}"`);
  }
  if (!Array.isArray(m.resources) || m.resources.length === 0) {
    throw new ManifestError('invalidManifest', 'missing "resources"');
  }
  if (!Array.isArray(m.types)) throw new ManifestError('invalidManifest', 'missing "types"');

  // Resources are either "stream" or { name: "stream", types: [...], ... }.
  const resources = [
    ...new Set(
      m.resources
        .map((r) =>
          isStr(r) ? r : r && typeof r === 'object' ? (r as { name?: unknown }).name : null,
        )
        .filter(isStr),
    ),
  ];
  if (resources.length === 0) throw new ManifestError('invalidManifest', 'empty "resources"');

  const catalogs: AddonCatalog[] = Array.isArray(m.catalogs)
    ? m.catalogs.flatMap((c) => {
        if (!c || typeof c !== 'object') return [];
        const { type, id, name, extra, extraRequired } = c as Record<string, unknown>;
        if (!isStr(type) || !isStr(id)) return [];
        const required =
          (Array.isArray(extraRequired) && extraRequired.length > 0) ||
          (Array.isArray(extra) &&
            extra.some(
              (e) =>
                !!e && typeof e === 'object' && (e as { isRequired?: unknown }).isRequired === true,
            ));
        return [
          {
            type,
            id,
            name: isStr(name) ? name : null,
            ...(required ? { extraRequired: true } : {}),
          },
        ];
      })
    : [];

  const hints = (m.behaviorHints ?? {}) as Record<string, unknown>;

  return {
    addon_id: (m.id as string).slice(0, 200),
    name: (m.name as string).trim().slice(0, 100),
    version: (m.version as string).trim().slice(0, 50),
    description: isStr(m.description) ? m.description.trim().slice(0, 2000) : null,
    logo: httpUrl(m.logo) ?? httpUrl(m.icon),
    types: [...new Set(m.types.filter(isStr))],
    resources,
    catalogs,
    configurationRequired: hints.configurationRequired === true,
    manifest: m,
  };
}

/** Fetch straight from the browser: Stremio addons serve permissive CORS headers. */
export async function fetchManifest(url: string, signal?: AbortSignal): Promise<ParsedManifest> {
  let res: Response;
  try {
    res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new ManifestError('unreachable');
  }
  if (!res.ok) throw new ManifestError('unreachable', `HTTP ${res.status}`);

  let json: unknown;
  try {
    json = await res.json();
  } catch {
    throw new ManifestError('notJson');
  }
  return parseManifest(json);
}
