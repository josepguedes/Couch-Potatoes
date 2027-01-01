/**
 * Does live sport answer from another address? Asks as the player does, down to the first
 * bytes of video.
 *
 *   npm run live:test -- "<manifest url>" "sport tv"
 *   npm run live:test -- "<stream url>"
 *
 *   --proxy http://user:pass@host:port   go out through that machine (its address is the one seen)
 *   --ip 1.2.3.4                         only claim the address, in X-Forwarded-For: it works
 *                                        with servers that believe the header, and no others
 *
 * Manifest URLs often hold keys, so only host names are ever printed.
 */
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { addonGet, type AddonStream } from '../src/features/addons/stremio.ts';
import { reach } from '../src/features/sports/probe.ts';
import { fetchLive, fetchShelves, fetchSources, rankSources } from '../src/features/sports/sports.ts';

/** How many channels that match the name are tried, and how many sources of each. */
const CHANNELS = 3;
const SOURCES = 8;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { proxy: { type: 'string' }, ip: { type: 'string' } },
});
const [target, wanted = ''] = positionals;
if (!target) {
  console.error('Usage: npm run live:test -- "<manifest or stream url>" [channel] [--proxy …] [--ip …]');
  process.exit(2);
}

// Node only reads the proxy as it starts, so this runs itself again with it set.
if (values.proxy && !process.env.NODE_USE_ENV_PROXY) {
  const child = spawnSync(process.execPath, [...process.execArgv, ...process.argv.slice(1)], {
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_USE_ENV_PROXY: '1',
      HTTP_PROXY: values.proxy,
      HTTPS_PROXY: values.proxy,
    },
  });
  process.exit(child.status ?? 1);
}

const plain = globalThis.fetch;
if (values.ip) {
  const ip = values.ip;
  globalThis.fetch = (input, init) => {
    const headers = new Headers(init?.headers);
    headers.set('X-Forwarded-For', ip);
    headers.set('X-Real-IP', ip);
    return plain(input, { ...init, headers });
  };
}

const why = (err: unknown) =>
  err instanceof Error ? ((err.cause as Error | undefined)?.message ?? err.message) : String(err);
const host = (url: string) => new URL(url).host;

async function tryLink(url: string, label = '') {
  const started = Date.now();
  try {
    await reach(url, AbortSignal.timeout(10_000));
    console.log(`  ✓ ${host(url)} ${label} (${Date.now() - started} ms)`);
    return true;
  } catch (err) {
    console.log(`  ✗ ${host(url)} ${label}: ${why(err)}`);
    return false;
  }
}

try {
  const trace = await (await plain('https://www.cloudflare.com/cdn-cgi/trace')).text();
  const seen = (key: string) => new RegExp(`^${key}=(.*)$`, 'm').exec(trace)?.[1];
  console.log(`Going out as ${seen('ip')} (${seen('loc')})`);
} catch (err) {
  console.error(`No way out${values.proxy ? ' through the proxy' : ''}: ${why(err)}`);
  process.exit(1);
}
if (values.ip) console.log(`Claiming to be ${values.ip}`);

const url = target.replace(/^stremio:\/\//, 'https://');
if (!new URL(url).pathname.endsWith('manifest.json')) {
  process.exit((await tryLink(url)) ? 0 : 1);
}

const manifest = (await addonGet(url)) as { name?: string; catalogs?: unknown[] };
const addon = {
  id: url,
  name: manifest.name ?? host(url),
  manifest_url: url,
  catalogs: manifest.catalogs ?? [],
  manifest,
} as never;

const listed = await Promise.allSettled([
  fetchLive([addon]),
  fetchShelves(addon).then((shelves) => shelves.flatMap((s) => s.items)),
]);
const items = listed.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
const found = items.filter((i) => i.name.toLowerCase().includes(wanted.toLowerCase()));
console.log(`${items.length} channels and matches listed, ${found.length} match "${wanted}"`);

let good = 0;
for (const item of found.slice(0, CHANNELS)) {
  console.log(`\n${item.name}`);
  let streams: AddonStream[];
  try {
    streams = await fetchSources([addon], item.ids ?? [item.id]);
  } catch (err) {
    console.log(`  ✗ ${why(err)}`);
    continue;
  }
  const { playable } = rankSources(streams, { canPlayHevc: true, secure: false });
  if (!playable.length) console.log('  ✗ No source that plays');
  for (const s of playable.slice(0, SOURCES))
    if (await tryLink(s.href, (s.name ?? '').replace(/\s+/g, ' '))) good++;
}
console.log(`\n${good} sources answered`);
process.exit(good ? 0 : 1);
