import assert from 'node:assert/strict';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { sendError } from '../src/http.ts';
import {
  HEAD_BYTES,
  TAIL_BYTES,
  forgetRemote,
  pieces,
  remoteFile,
  serveRemote,
} from '../src/remote.ts';

const SIZE = HEAD_BYTES + TAIL_BYTES + 3_000_000;
// Bytes that tell their own position, so a wrong slice can't pass by luck.
const FILE = Buffer.alloc(SIZE);
for (let i = 0; i < SIZE; i++) FILE[i] = (i * 31 + (i >> 8)) & 255;

const allow = async () => {};

/** A server like a debrid CDN: answers Range with 206, counts what it was asked. */
function upstream(options: { ranges: boolean }) {
  const asked: string[] = [];
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const range = req.headers.range ?? '';
    asked.push(range);
    const m = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!m || !options.ranges) {
      res.writeHead(200, { 'Content-Length': SIZE }).end(FILE);
      return;
    }
    const start = m[1] === '' ? SIZE - Number(m[2]) : Number(m[1]);
    const end = m[1] === '' || m[2] === '' ? SIZE - 1 : Math.min(Number(m[2]), SIZE - 1);
    res
      .writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${SIZE}`,
        'Content-Length': end - start + 1,
        'Content-Type': 'video/x-matroska',
      })
      .end(FILE.subarray(start, end + 1));
  });
  return { server, asked };
}

const listen = (server: Server) =>
  new Promise<string>((resolve) =>
    server.listen(0, '127.0.0.1', () =>
      resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`),
    ),
  );

describe('remote files', () => {
  const cdn = upstream({ ranges: true });
  const plain = upstream({ ranges: false });
  let cdnUrl = '';
  let plainUrl = '';
  let front: Server;
  let frontUrl = '';
  let id = '';

  before(async () => {
    cdnUrl = (await listen(cdn.server)) + '/film.mkv';
    plainUrl = (await listen(plain.server)) + '/film.mkv';
    front = createServer((req, res) => {
      const m = /^\/remote\/([a-f0-9]{32})$/.exec(req.url ?? '');
      if (!m) return void res.writeHead(404).end();
      // As the real server answers errors.
      serveRemote(req, res, m[1]!).catch((err) => sendError(res, err));
    });
    frontUrl = await listen(front);
    const remote = await remoteFile(cdnUrl, allow);
    assert.ok(remote);
    id = remote.id;
  });
  after(() => {
    cdn.server.close();
    plain.server.close();
    front.close();
  });

  const get = async (range?: string) => {
    const res = await fetch(`${frontUrl}/remote/${id}`, range ? { headers: { Range: range } } : {});
    return { status: res.status, buf: Buffer.from(await res.arrayBuffer()), res };
  };

  it('keeps the start and the end of the file with two requests', () => {
    assert.deepEqual(cdn.asked.toSorted(), [`bytes=-${TAIL_BYTES}`, `bytes=0-${HEAD_BYTES - 1}`]);
  });

  it('reads the ends once, however many ask', async () => {
    const [a, b] = await Promise.all([remoteFile(cdnUrl, allow), remoteFile(cdnUrl, allow)]);
    assert.equal(a, b);
    assert.equal(cdn.asked.length, 2);
  });

  it('answers the start and the end without asking the server again', async () => {
    const before = cdn.asked.length;
    const head = await get('bytes=5966-33297');
    assert.equal(head.status, 206);
    assert.ok(head.buf.equals(FILE.subarray(5966, 33298)));
    const tail = await get(`bytes=${SIZE - 100_000}-`);
    assert.equal(tail.status, 206);
    assert.ok(tail.buf.equals(FILE.subarray(SIZE - 100_000)));
    assert.equal(cdn.asked.length, before);
  });

  it('sends the right bytes from the middle, and across the kept start', async () => {
    const middle = await get('bytes=1500000-1700000');
    assert.ok(middle.buf.equals(FILE.subarray(1_500_000, 1_700_001)));
    assert.equal(middle.res.headers.get('content-range'), `bytes 1500000-1700000/${SIZE}`);
    const across = await get(`bytes=${HEAD_BYTES - 1000}-${HEAD_BYTES + 5000}`);
    assert.ok(across.buf.equals(FILE.subarray(HEAD_BYTES - 1000, HEAD_BYTES + 5001)));
  });

  it('sends a read that runs from the middle into the kept end', async () => {
    const from = SIZE - TAIL_BYTES - 500;
    const last = await get(`bytes=${from}-`);
    assert.ok(last.buf.equals(FILE.subarray(from)));
  });

  it('sends the whole file when no range is asked', async () => {
    const all = await get();
    assert.equal(all.status, 200);
    assert.ok(all.buf.equals(FILE));
  });

  it('refuses a position past the end', async () => {
    assert.equal((await get(`bytes=${SIZE}-`)).status, 416);
  });

  it('is not used for a server without Range: the file is read directly', async () => {
    assert.equal(await remoteFile(plainUrl, allow), null);
  });

  it('forgets a file for new readers without cutting off the one already reading it', async () => {
    forgetRemote(cdnUrl);
    // ffmpeg converting the video keeps reading from the same address...
    const same = await get('bytes=0-10');
    assert.equal(same.status, 206);
    assert.ok(same.buf.equals(FILE.subarray(0, 11)));
    // ...while the next one starts afresh.
    const again = await remoteFile(cdnUrl, allow);
    assert.ok(again);
    assert.notEqual(again.id, id);
  });
});

/** Reads a whole read, ignoring the bytes. */
const drain = async (read: AsyncIterable<Buffer>) => {
  let n = 0;
  for await (const p of read) n += p.length;
  return n;
};

describe('pieces (a long read in parts, a few at once)', () => {
  const data = Buffer.alloc(9_000_000);
  for (let i = 0; i < data.length; i++) data[i] = (i * 7 + (i >> 9)) & 255;
  /** A server that answers any Range, counts the requests and how many ran at the same time. */
  const fake = () => {
    const stats = { asked: 0, now: 0, peak: 0 };
    const fetcher = (async (_url: unknown, init?: RequestInit) => {
      const [a, b] = /bytes=(\d+)-(\d+)/
        .exec(String((init?.headers as Record<string, string>).Range))!
        .slice(1)
        .map(Number);
      stats.asked++;
      stats.now++;
      stats.peak = Math.max(stats.peak, stats.now);
      await new Promise((r) => setTimeout(r, 5));
      stats.now--;
      return new Response(data.subarray(a!, b! + 1), { status: 206 });
    }) as typeof fetch;
    return { stats, fetcher };
  };

  it('hands over exactly the bytes asked for, in order', async () => {
    const { fetcher } = fake();
    const parts: Buffer[] = [];
    for await (const p of pieces(
      'http://x',
      1000,
      data.length - 1,
      new AbortController().signal,
      fetcher,
    ))
      parts.push(p);
    assert.ok(Buffer.concat(parts).equals(data.subarray(1000)));
  });

  it('reads several parts at once once the read is long', async () => {
    const { fetcher, stats } = fake();
    await drain(pieces('http://x', 0, data.length - 1, new AbortController().signal, fetcher));
    assert.ok(stats.peak >= 2 && stats.peak <= 3, 'parts in flight: ' + stats.peak);
  });

  it('asks for next to nothing when the reader leaves after a short look', async () => {
    const { fetcher, stats } = fake();
    for await (const first of pieces(
      'http://x',
      0,
      data.length - 1,
      new AbortController().signal,
      fetcher,
    )) {
      assert.ok(first.length > 0);
      break;
    }
    assert.ok(stats.asked <= 2, 'requests: ' + stats.asked);
  });

  it('fails when the server does not answer ranges', async () => {
    const fetcher = (async () => new Response('whole file', { status: 200 })) as typeof fetch;
    await assert.rejects(async () => {
      await drain(pieces('http://x', 0, 100, new AbortController().signal, fetcher));
    });
  });
});
