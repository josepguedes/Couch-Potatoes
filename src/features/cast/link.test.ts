import { beforeEach, describe, expect, it, vi } from 'vitest';

type Sent = { event: string; payload: { d: string } };
const bus = vi.hoisted(() => ({
  lines: [] as { topic: string; on: Map<string, (m: { payload: unknown }) => void> }[],
  said: [] as { event: string; payload: { d: string } }[],
  signIn: vi.fn(),
}));

const live = vi.hoisted(() => ({
  client: {
    channel: (topic: string) => {
      const line = {
        topic,
        on: new Map<string, (m: { payload: unknown }) => void>(),
      };
      const api = {
        on: (_: string, { event }: { event: string }, cb: (m: { payload: unknown }) => void) => {
          line.on.set(event, cb);
          return api;
        },
        subscribe: () => bus.lines.push(line),
        send: async (m: Sent) => {
          bus.said.push(m);
          for (const l of bus.lines)
            if (l !== line && l.topic === topic) l.on.get(m.event)?.({ payload: m.payload });
        },
      };
      return api;
    },
    removeChannel: async () => {},
  },
}));
vi.mock('@/lib/supabase', () => ({ supabase: live.client }));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ ...live.client, auth: { signInWithPassword: bus.signIn } }),
}));

import { linkTv, newCode, waitForPhone } from './link';
import { readCode } from './protocol';

beforeEach(() => {
  bus.lines.length = bus.said.length = 0;
  bus.signIn.mockReset();
  bus.signIn.mockResolvedValue({
    data: { session: { access_token: 'secret-access', refresh_token: 'secret-refresh' } },
    error: null,
  });
});

describe('signing a television in from a phone', () => {
  it('makes codes that can be typed', () => {
    for (let i = 0; i < 50; i++) expect(readCode(newCode())).not.toBeNull();
  });

  it('hands the television a session of its own, unreadable on the way', async () => {
    const code = newCode();
    const enter = vi.fn(async () => true);
    const stop = waitForPhone(code, enter);
    expect(await linkTv(code, 'a@b.c', 'pw')).toBe('done');
    expect(enter).toHaveBeenCalledExactlyOnceWith('secret-access', 'secret-refresh');
    expect(JSON.stringify(bus.said)).not.toMatch(/secret|a@b\.c|pw"/);
    stop();
  });

  it('says so when the television could not sign in, or the password is wrong', async () => {
    const code = newCode();
    const stop = waitForPhone(code, async () => false);
    expect(await linkTv(code, 'a@b.c', 'pw')).toBe('failed');
    bus.signIn.mockResolvedValue({ data: { session: null }, error: new Error('wrong') });
    await expect(linkTv(code, 'a@b.c', 'no')).rejects.toThrow('wrong');
    stop();
  });

  it('asks for no session when no television has the code', async () => {
    const other = vi.fn(async () => true);
    const stop = waitForPhone(newCode(), other);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    let end: string | null = null;
    void linkTv(newCode(), 'a@b.c', 'pw').then((r) => (end = r));
    while (!end) {
      await crypto.subtle.digest('SHA-256', new Uint8Array(1)); // the key is made for real
      vi.advanceTimersByTime(20);
    }
    vi.useRealTimers();
    expect(end).toBe('notFound');
    expect(bus.signIn).not.toHaveBeenCalled();
    expect(other).not.toHaveBeenCalled();
    stop();
  });
});
