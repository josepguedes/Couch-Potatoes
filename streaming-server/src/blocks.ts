/**
 * What has been read of a file on someone else's server, shared by everyone reading it: the
 * player, the subtitle sync, the converter. Each used to fetch its own copy over the same slow
 * line, so listening to a minute of a film cost as much as watching it, on top of watching it.
 * Here a piece is fetched once: what the player already has the sync reads at once, and what
 * the sync reads ahead is there when the player gets to it.
 */
import { totalmem } from 'node:os';

export const BLOCK_BYTES = 256 * 1024;
/**
 * A debrid server gives one connection about 1.6 MB/s and several together about twice that
 * (measured: 48 MB took 30 s on one connection and 14 s on two or more). A long read is
 * therefore fetched in pieces, a few at a time, and handed on in order. A read that stops
 * after a few hundred KB (ffmpeg jumping about in the file) never gets past the first, small
 * pieces, so nothing is wasted on it.
 */
const PIECE_BLOCKS = 8;
const LANES = 3;
/** Until this much has been read, one small piece at a time. */
const RAMP_BYTES = 2 * 1024 * 1024;
const MB = 1024 * 1024;
/** Several minutes of an episode; less on a computer with little memory. */
const KEEP_BYTES = Math.min(192 * MB, Math.max(64 * MB, totalmem() / 32));

/**
 * What is kept ready after the player: over a minute of an episode, so a line that falters is not
 * seen. The browser itself keeps only a few seconds of a video that comes from this computer.
 */
export const AHEAD_BLOCKS = 128;

export class NoRange extends Error {}

/** One request, for blocks that follow each other. Dropped when nobody waits for any of them. */
type Job = { waiting: number; done: boolean; drop: () => void };
type Block = { ready: Promise<Buffer>; size: number; job: Job | null };

export type Source = { id: string; target: string; size: number };

export class BlockStore {
  private blocks = new Map<string, Block>();
  private kept = 0;
  private keep: number;
  private fetcher: typeof fetch;

  constructor(keep = KEEP_BYTES, fetcher: typeof fetch = (...a) => fetch(...a)) {
    this.keep = keep;
    this.fetcher = fetcher;
  }

  /**
   * The bytes `from`–`to` of the file, in order. `turn` is waited for before each part that had
   * to be fetched for this reader is handed over (parts already here cost the line nothing).
   */
  async *read(
    file: Source,
    from: number,
    to: number,
    signal: AbortSignal,
    turn?: (bytes: number) => Promise<void>,
    /** How many blocks may be waiting for the reader. */
    ahead = LANES * PIECE_BLOCKS,
  ): AsyncGenerator<Buffer> {
    const last = Math.floor(to / BLOCK_BYTES);
    const queue: { index: number; block: Block; job: Job | null; mine: boolean }[] = [];
    let next = Math.floor(from / BLOCK_BYTES);
    let delivered = 0;
    let asked = 0;
    let ended = false;
    const fill = () => {
      const ramp = delivered < RAMP_BYTES;
      while (next <= last && queue.length < ahead) {
        const open = new Set(queue.flatMap((q) => (q.job && !q.job.done ? [q.job] : [])));
        if (open.size >= (ramp ? 1 : LANES)) return;
        const mine = !this.blocks.has(this.key(file, next));
        if (mine) {
          const most = ramp ? 1 << Math.min(2, asked) : PIECE_BLOCKS;
          asked++;
          let end = next;
          while (end < last && end - next + 1 < most && !this.blocks.has(this.key(file, end + 1)))
            end++;
          this.request(file, next, end);
          for (; next <= end; next++) take(next, true);
        } else take(next++, false);
      }
    };
    const take = (index: number, mine: boolean) => {
      const key = this.key(file, index);
      const block = this.blocks.get(key)!;
      // Used again: the last to be forgotten.
      this.blocks.delete(key);
      this.blocks.set(key, block);
      const job = block.job;
      if (job) job.waiting++;
      queue.push({ index, block, job, mine });
      // Goes on by itself while the reader is busy with what it has.
      if (job)
        void block.ready.then(
          () => ended || signal.aborted || fill(),
          () => {},
        );
    };
    const leave = (job: Job | null) => {
      if (job && --job.waiting === 0 && !job.done) job.drop();
    };
    const gone = new Promise<never>((_, reject) => {
      if (signal.aborted) reject(new Error('aborted'));
      else signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    });
    gone.catch(() => {});
    try {
      fill();
      while (queue.length) {
        const { index, block, mine } = queue[0]!;
        const buf = await Promise.race([block.ready, gone]);
        leave(queue.shift()!.job);
        const start = index * BLOCK_BYTES;
        const part = buf.subarray(Math.max(0, from - start), Math.min(buf.length, to - start + 1));
        delivered += part.length;
        fill();
        if (mine && turn) await turn(part.length);
        yield part;
      }
    } finally {
      ended = true;
      for (const q of queue) leave(q.job);
    }
  }

  private key(file: Source, index: number): string {
    return `${file.id}|${index}`;
  }

  /** Asks for the blocks `first`–`end` in one go; each is there as soon as its own bytes are. */
  private request(file: Source, first: number, end: number): void {
    const ctrl = new AbortController();
    const a = first * BLOCK_BYTES;
    const b = Math.min(file.size, (end + 1) * BLOCK_BYTES) - 1;
    const pending: { key: string; give: (buf: Buffer) => void; fail: (e: unknown) => void }[] = [];
    const failed = (err: unknown) => {
      job.done = true;
      for (const p of pending.splice(0)) {
        this.blocks.delete(p.key);
        p.fail(err);
      }
    };
    const job: Job = {
      waiting: 0,
      done: false,
      drop: () => {
        // Forgotten at once: whoever comes next asks again instead of joining a dead request.
        failed(new Error('aborted'));
        ctrl.abort();
      },
    };
    for (let i = first; i <= end; i++) {
      const key = this.key(file, i);
      const size = Math.min(file.size, (i + 1) * BLOCK_BYTES) - i * BLOCK_BYTES;
      const ready = new Promise<Buffer>((give, fail) => pending.push({ key, give, fail }));
      ready.catch(() => {});
      this.blocks.set(key, { ready, size, job });
    }
    const arrived = (buf: Buffer) => {
      const p = pending.shift()!;
      const block = this.blocks.get(p.key);
      if (block) {
        block.job = null;
        this.kept += block.size;
      }
      p.give(buf);
      this.trim();
    };
    void (async () => {
      const res = await this.fetcher(file.target, {
        headers: { Range: `bytes=${a}-${b}` },
        redirect: 'manual',
        signal: ctrl.signal,
      });
      if (res.status !== 206 || !res.body) {
        void res.body?.cancel().catch(() => {});
        throw new NoRange(`status ${res.status}`);
      }
      const total = b - a + 1;
      let got = 0;
      let block = Buffer.allocUnsafe(Math.min(BLOCK_BYTES, total));
      let filled = 0;
      for await (const piece of res.body as unknown as AsyncIterable<Uint8Array>) {
        let at = 0;
        while (at < piece.length && got < total) {
          const n = Math.min(piece.length - at, block.length - filled);
          block.set(piece.subarray(at, at + n), filled);
          at += n;
          got += n;
          filled += n;
          if (filled === block.length) {
            if (job.done) return;
            // Before the last block is handed over: whoever gets it may ask for the next part.
            if (got >= total) job.done = true;
            arrived(block);
            filled = 0;
            block = Buffer.allocUnsafe(Math.min(BLOCK_BYTES, total - got));
          }
        }
        if (got >= total) break;
      }
      if (got < total) throw new Error('The file stopped halfway');
    })().catch(failed);
  }

  private trim(): void {
    if (this.kept <= this.keep) return;
    for (const [key, block] of this.blocks) {
      if (block.job) continue; // still coming
      this.blocks.delete(key);
      this.kept -= block.size;
      if (this.kept <= this.keep) return;
    }
  }
}
