import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchManifest, ManifestError, normalizeManifestUrl, parseManifest } from './manifest';

describe('normalizeManifestUrl', () => {
  it('keeps a proper manifest URL', () => {
    expect(normalizeManifestUrl('https://v3-cinemeta.strem.io/manifest.json')).toBe(
      'https://v3-cinemeta.strem.io/manifest.json',
    );
  });

  it('converts stremio:// links and adds a missing scheme', () => {
    expect(normalizeManifestUrl('stremio://example.com/abc/manifest.json')).toBe(
      'https://example.com/abc/manifest.json',
    );
    expect(normalizeManifestUrl('  example.com/manifest.json ')).toBe(
      'https://example.com/manifest.json',
    );
  });

  it('appends /manifest.json to a base URL', () => {
    expect(normalizeManifestUrl('https://example.com/config123/')).toBe(
      'https://example.com/config123/manifest.json',
    );
    expect(normalizeManifestUrl('https://example.com')).toBe('https://example.com/manifest.json');
  });

  it('rejects junk and non-http schemes', () => {
    for (const bad of [
      '',
      '   ',
      'not a url',
      'ftp://example.com/manifest.json',
      'javascript:alert(1)',
    ]) {
      expect(() => normalizeManifestUrl(bad)).toThrow(ManifestError);
    }
  });
});

const valid = {
  id: 'org.example.addon',
  name: 'Example',
  version: '1.2.0',
  description: 'Does things',
  logo: 'https://example.com/logo.png',
  types: ['movie', 'series'],
  resources: ['catalog', { name: 'meta', types: ['movie'] }, 'catalog'],
  catalogs: [
    { type: 'movie', id: 'top', name: 'Top' },
    { type: 'series', id: 'new' },
    { bad: 1 },
    { type: 'movie', id: 'search', extra: [{ name: 'search', isRequired: true }] },
  ],
};

describe('parseManifest', () => {
  it('extracts the useful fields', () => {
    const p = parseManifest(valid);
    expect(p).toMatchObject({
      addon_id: 'org.example.addon',
      name: 'Example',
      version: '1.2.0',
      description: 'Does things',
      logo: 'https://example.com/logo.png',
      types: ['movie', 'series'],
      resources: ['catalog', 'meta'],
      catalogs: [
        { type: 'movie', id: 'top', name: 'Top' },
        { type: 'series', id: 'new', name: null },
        { type: 'movie', id: 'search', name: null, extraRequired: true },
      ],
      configurationRequired: false,
    });
    expect(p.manifest).toBe(valid);
  });

  it('ignores non-http logos and reads configurationRequired', () => {
    const p = parseManifest({
      ...valid,
      logo: 'javascript:alert(1)',
      behaviorHints: { configurationRequired: true },
    });
    expect(p.logo).toBeNull();
    expect(p.configurationRequired).toBe(true);
  });

  it('rejects manifests missing required fields', () => {
    expect(() => parseManifest(null)).toThrow(ManifestError);
    expect(() => parseManifest([])).toThrow(ManifestError);
    expect(() => parseManifest({ ...valid, id: '' })).toThrow(/id/);
    expect(() => parseManifest({ ...valid, resources: [] })).toThrow(/resources/);
    expect(() => parseManifest({ ...valid, types: undefined })).toThrow(/types/);
  });
});

describe('fetchManifest', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('maps network, HTTP and JSON failures to ManifestError codes', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(fetchManifest('https://x.com/manifest.json')).rejects.toMatchObject({
      code: 'unreachable',
    });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('nope', { status: 404 })));
    await expect(fetchManifest('https://x.com/manifest.json')).rejects.toMatchObject({
      code: 'unreachable',
    });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>', { status: 200 })));
    await expect(fetchManifest('https://x.com/manifest.json')).rejects.toMatchObject({
      code: 'notJson',
    });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(valid)));
    await expect(fetchManifest('https://x.com/manifest.json')).resolves.toMatchObject({
      name: 'Example',
    });
  });
});
