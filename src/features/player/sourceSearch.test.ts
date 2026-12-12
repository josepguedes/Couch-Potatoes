import { describe, expect, it, vi } from 'vitest';
import type { Addon } from '@/lib/database.types';
import { searchSources } from './sourceSearch';

const addon = (name: string, url: string): Addon =>
  ({
    id: name,
    name,
    manifest_url: url,
    manifest: { id: name, resources: ['stream'], types: ['movie'] },
  }) as unknown as Addon;

const TORRENTIO = addon('Torrentio', 'https://torrentio.strem.fun/providers=yts/manifest.json');
const OTHER = addon('Other', 'https://other.example/manifest.json');
const reply = (...urls: string[]) => ({ streams: urls.map((url) => ({ url, name: 'x' })) });

describe('searchSources', () => {
  it('keeps what only the unfiltered Torrentio request lists, filtered first, no repeats', async () => {
    const get = vi.fn(async (url: string) =>
      url.includes('qualityfilter')
        ? reply('https://v/a.mp4')
        : reply('https://v/a.mp4', 'https://v/cam.mp4'),
    );
    const { streams } = await searchSources([TORRENTIO], 'movie', 'tt1', { get });
    expect(get).toHaveBeenCalledTimes(2);
    expect(streams.map((s) => s.href)).toEqual(['https://v/a.mp4', 'https://v/cam.mp4']);
  });

  it('asks again after a server error, and reports an addon that keeps failing', async () => {
    let calls = 0;
    const get = async (url: string) => {
      if (url.startsWith('https://other.example')) {
        if (++calls === 1) throw new Error('Addon request failed (503)');
        return reply('https://v/b.mp4');
      }
      throw new Error('Addon request failed (500)');
    };
    const { streams, reports } = await searchSources([OTHER, TORRENTIO], 'movie', 'tt1', {
      get,
      backoffMs: 0,
    });
    expect(streams.map((s) => s.href)).toEqual(['https://v/b.mp4']);
    expect(reports.find((r) => r.name === 'Other')?.error).toBeNull();
    expect(reports.find((r) => r.name === 'Torrentio')?.error).toContain('500');
  });

  it('does not repeat a request that was refused', async () => {
    const get = vi.fn(async () => {
      throw new Error('Addon request failed (404)');
    });
    await searchSources([OTHER], 'movie', 'tt1', { get, backoffMs: 0 });
    expect(get).toHaveBeenCalledTimes(1);
  });
});
