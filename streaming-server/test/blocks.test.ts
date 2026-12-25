import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BLOCK_BYTES, BlockStore } from '../src/blocks.ts';

const data = Buffer.alloc(12 * 1024 * 1024 + 123);
for (let i = 0; i < data.length; i++) data[i] = (i * 31 + (i >> 8)) & 255;
const file = { id: 'a', target: 'http://x', size: data.length };

function fake(keep?: number) {
  const stats = { asked: 0, bytes: 0, now: 0, peak: 0, dropped: 0 };
  const fetcher = (async (_: string, init: RequestInit) => {
    const [a, b] = /bytes=(\d+)-(\d+)/
      .exec((init.headers as Record<string, string>).Range!)!
      .slice(1)
      .map(Number) as [number, number];
    stats.asked++;
    stats.now++;
    stats.peak = Math.max(stats.peak, stats.now);
    init.signal!.addEventListener('abort', () => stats.dropped++);
    await new Promise((r) => setTimeout(r, 5));
    init.signal!.throwIfAborted();
    stats.now--;
    stats.bytes += b - a + 1;
    return new Response(data.subarray(a, b + 1), { status: 206 });
  }) as unknown as typeof fetch;
  return { stats, store: new BlockStore(keep, fetcher) };
}

const all = async (store: BlockStore, from: number, to: number) => {
  const parts: Buffer[] = [];
  for await (const p of store.read(file, from, to, new AbortController().signal)) parts.push(p);
  return Buffer.concat(parts);
};

describe('BlockStore (one copy of what is read, for every reader)', () => {
  it('hands over exactly the bytes asked for, in order', async () => {
    const { store } = fake();
    for (const [a, b] of [
      [1000, data.length - 1],
      [0, 0],
      [BLOCK_BYTES - 1, BLOCK_BYTES],
      [data.length - 5, data.length - 1],
    ] as const)
      assert.ok((await all(store, a, b)).equals(data.subarray(a, b + 1)), `${a}-${b}`);
  });

  it('reads several parts at once once the read is long', async () => {
    const { store, stats } = fake();
    await all(store, 0, data.length - 1);
    assert.ok(stats.peak >= 2 && stats.peak <= 3, 'parts in flight: ' + stats.peak);
  });

  it('fetches once what two readers read, together or one after the other', async () => {
    const { store, stats } = fake();
    const [a, b] = await Promise.all([
      all(store, 0, data.length - 1),
      all(store, 500_000, data.length - 1),
    ]);
    assert.ok(a.equals(data) && b.equals(data.subarray(500_000)));
    await all(store, 100, 5_000_000);
    assert.equal(stats.bytes, data.length);
  });

  it('asks for next to nothing when the reader leaves after a short look', async () => {
    const { store, stats } = fake();
    for await (const first of store.read(file, 0, data.length - 1, new AbortController().signal)) {
      assert.ok(first.length > 0);
      break;
    }
    assert.ok(stats.asked <= 2, 'requests: ' + stats.asked);
  });

  it('goes on reading for a reader that is busy, up to the limit it was given', async () => {
    const { store, stats } = fake();
    const read = store.read(file, 0, data.length - 1, new AbortController().signal, undefined, 20);
    await read.next();
    await new Promise((r) => setTimeout(r, 300));
    assert.ok(stats.bytes >= 20 * BLOCK_BYTES, 'read ahead: ' + stats.bytes);
    assert.ok(stats.bytes <= 32 * BLOCK_BYTES, 'read ahead: ' + stats.bytes);
    await read.return(undefined);
  });

  it('a reader that leaves does not take the request from another', async () => {
    const { store } = fake();
    const ctrl = new AbortController();
    const leaving = (async () => {
      for await (const _ of store.read(file, 0, data.length - 1, ctrl.signal));
    })();
    const staying = all(store, 0, data.length - 1);
    setTimeout(() => ctrl.abort(), 12);
    await assert.rejects(leaving);
    assert.ok((await staying).equals(data));
  });

  it('drops a request nobody waits for, and asks again when needed', async () => {
    const { store, stats } = fake();
    const ctrl = new AbortController();
    const leaving = (async () => {
      for await (const _ of store.read(file, 0, 1_000_000, ctrl.signal));
    })();
    ctrl.abort();
    await assert.rejects(leaving);
    assert.equal(stats.dropped, 1);
    assert.ok((await all(store, 0, 1_000_000)).equals(data.subarray(0, 1_000_001)));
  });

  it('keeps no more than it may', async () => {
    const { store, stats } = fake(2 * 1024 * 1024);
    await all(store, 0, data.length - 1);
    const before = stats.bytes;
    await all(store, 0, BLOCK_BYTES - 1);
    assert.equal(stats.bytes, before + BLOCK_BYTES);
  });

  it('only what had to be fetched waits its turn', async () => {
    const { store } = fake();
    await all(store, 0, 4 * BLOCK_BYTES - 1);
    let waited = 0;
    for await (const _ of store.read(
      file,
      0,
      8 * BLOCK_BYTES - 1,
      new AbortController().signal,
      async (n) => void (waited += n),
    ));
    assert.equal(waited, 4 * BLOCK_BYTES);
  });

  it('fails when the server does not answer ranges', async () => {
    const store = new BlockStore(
      undefined,
      (async () => new Response('whole file', { status: 200 })) as typeof fetch,
    );
    await assert.rejects(all(store, 0, 100));
  });
});
