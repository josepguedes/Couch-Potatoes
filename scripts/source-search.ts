/**
 * Why does a title have (or not have) a source? Asks your stream addons exactly as the
 * player does and says what each one answered.
 *
 *   npm run sources -- tt1375666 --addon "<manifest url>" [--addon "<another>"]
 *   npm run sources -- tt0944947 --season 1 --episode 1 --addon "<manifest url>"
 *
 * Manifest URLs can also come from STREAM_ADDONS (comma separated). They often hold debrid
 * keys, so only the host name is ever printed.
 */
import { parseArgs } from 'node:util';
import { addonGet, videoId } from '../src/features/addons/stremio.ts';
import { parseStreamInfo, streamLabel, isUncachedDebrid } from '../src/features/player/ranking.ts';
import { searchSources } from '../src/features/player/sourceSearch.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    season: { type: 'string' },
    episode: { type: 'string' },
    addon: { type: 'string', multiple: true, default: [] },
  },
});

const imdb = positionals[0];
const urls = [
  ...new Set([...(values.addon ?? []), ...(process.env.STREAM_ADDONS ?? '').split(',')]),
]
  .map((u) => u.trim().replace(/^stremio:\/\//, 'https://'))
  .filter(Boolean);
if (!imdb || !/^tt\d+$/.test(imdb) || urls.length === 0) {
  console.error(
    'Usage: npm run sources -- <imdb id> --addon "<manifest url>" [--season N --episode N]',
  );
  process.exit(2);
}
const episode =
  values.season && values.episode
    ? { season: +values.season, episode: +values.episode }
    : undefined;
const type = episode ? 'series' : 'movie';
const id = videoId(imdb, episode);
const host = (u: string) => new URL(u).host;

const addons = [];
for (const url of urls) {
  try {
    const manifest = (await addonGet(url)) as { name?: string };
    addons.push({
      id: url,
      name: `${manifest.name ?? 'addon'} (${host(url)})`,
      manifest_url: url,
      manifest,
    });
  } catch (err) {
    console.log(
      `✗ ${host(url)}: manifest not readable (${err instanceof Error ? err.message : err})`,
    );
  }
}

const { streams, reports } = await searchSources(addons as never, type, id, { retries: 2 });
console.log(`\n${id} (${type})\n`);
for (const r of reports) {
  console.log(
    `${r.error && !r.count ? '✗' : '✓'} ${r.name}: ${r.count} sources · ${r.requests} requests · ${(r.ms / 1000).toFixed(1)} s${r.error ? ` · ${r.error}` : ''}`,
  );
}
for (const a of addons) {
  if (!reports.some((r) => r.name === a.name)) {
    console.log(`– ${a.name}: its manifest doesn't offer streams for this kind of title`);
  }
}

const count = (f: (s: (typeof streams)[number]) => boolean) => streams.filter(f).length;
console.log(`\n${streams.length} sources in total`);
console.log(
  `  direct, ready to play:      ${count((s) => s.kind === 'direct' && !isUncachedDebrid(s, parseStreamInfo(s)))}`,
);
console.log(
  `  debrid, not cached yet:     ${count((s) => s.kind === 'direct' && isUncachedDebrid(s, parseStreamInfo(s)))}`,
);
console.log(`  torrents (need the server): ${count((s) => s.kind === 'torrent')}`);
console.log(`  open another site only:     ${count((s) => s.kind === 'external')}\n`);
for (const s of streams.slice(0, 12)) {
  console.log(
    `  ${s.kind.padEnd(8)} ${streamLabel(parseStreamInfo(s)) || (s.name ?? '').split('\n')[0]}`,
  );
}
process.exit(streams.length ? 0 : 1);
