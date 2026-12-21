import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { directUrl, knownTarget } from '../src/resolve.ts';

test('a redirecting link is followed once and remembered', async () => {
  let asked = 0;
  const files = createServer((_req, res) => res.writeHead(206).end('a'));
  await new Promise<void>((r) => files.listen(0, '127.0.0.1', r));
  const target = `http://127.0.0.1:${(files.address() as AddressInfo).port}/film.mkv`;
  const resolver = createServer((_req, res) => {
    asked++;
    res.writeHead(302, { location: target }).end();
  });
  await new Promise<void>((r) => resolver.listen(0, '127.0.0.1', r));
  const link = `http://127.0.0.1:${(resolver.address() as AddressInfo).port}/resolve/x`;
  const allow = async () => {};

  const both = await Promise.all([directUrl(link, allow), directUrl(link, allow)]);
  assert.deepEqual(both, [target, target]);
  assert.equal(await directUrl(link, allow), target);
  assert.equal(knownTarget(link), target);
  assert.equal(asked, 1);
  files.close();
  resolver.close();
});

test('an address that cannot be followed is used as it is', async () => {
  const link = 'http://127.0.0.1:1/nothing';
  assert.equal(await directUrl(link), link);
});
