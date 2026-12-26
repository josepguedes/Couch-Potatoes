/**
 * Signing a television in from a phone. The television shows a code (and a QR code with it); the
 * phone opens a session just for the television, with the account's own password typed there, and
 * hands it over on the live channel, encrypted with a key made from the code (protocol.ts).
 */
import { createClient, type RealtimeChannel } from '@supabase/supabase-js';
import { env } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import { CODE_ALPHABET, CODE_LENGTH, seal, secretOf, unseal, type Secret } from './protocol';

/** A client that has nothing to do with who is signed in on this device. */
const apart = (storageKey: string) =>
  createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey },
  });

type ToTv = { t: 'hello' } | { t: 'session'; access: string; refresh: string };
type FromTv = { t: 'here' } | { t: 'done'; ok: boolean };

export function newCode(): string {
  let code = '';
  while (code.length < CODE_LENGTH) {
    const n = crypto.getRandomValues(new Uint8Array(1))[0]!;
    // Every letter as likely as the others.
    if (n < 256 - (256 % CODE_ALPHABET.length)) code += CODE_ALPHABET[n % CODE_ALPHABET.length];
  }
  return code;
}
export const showCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;

const say = async (line: RealtimeChannel, secret: Secret, event: string, m: ToTv | FromTv) =>
  line.send({ type: 'broadcast', event, payload: { d: await seal(secret.key, m) } });

/** Hears what is said with this code; anything else is not for us. */
const listen = (line: RealtimeChannel, secret: Secret, event: string, cb: (m: unknown) => void) =>
  line.on('broadcast', { event }, ({ payload }) => {
    unseal(secret.key, String((payload as { d?: unknown }).d)).then(cb, () => {});
  });

/** The television's side: waits for a phone with this code. Gives back how to stop. */
export function waitForPhone(
  code: string,
  signIn: (access: string, refresh: string) => Promise<boolean>,
): () => void {
  let stopped = false;
  let line: RealtimeChannel | null = null;
  // Its own connection: the app's starts over when the session comes, before the answer is out.
  const client = apart('cp.tv-code');
  void secretOf(code).then((secret) => {
    if (stopped) return;
    line = client.channel(secret.topic, { config: { broadcast: { self: false } } });
    const mine = line;
    listen(mine, secret, 'to-tv', (said) => {
      const m = said as ToTv;
      if (stopped) return;
      if (m.t === 'hello') void say(mine, secret, 'from-tv', { t: 'here' });
      else if (m.t === 'session')
        void signIn(m.access, m.refresh)
          .catch(() => false)
          .then((ok) => say(mine, secret, 'from-tv', { t: 'done', ok }));
    }).subscribe();
  });
  return () => {
    stopped = true;
    // A moment later: signing in takes this page away before the phone has been told.
    setTimeout(() => line && void client.removeChannel(line), 3000);
  };
}

export type LinkResult = 'done' | 'notFound' | 'failed';
const HELLO_MS = 1500;
const ANSWER_MS = 10_000;
const ENTER_MS = 20_000;

/** The phone's side. The password is only asked for by the account's server, as in any sign-in. */
export async function linkTv(code: string, email: string, password: string): Promise<LinkResult> {
  const secret = await secretOf(code);
  const line = supabase.channel(secret.topic, { config: { broadcast: { self: false } } });
  let heard: (m: FromTv) => void = () => {};
  /** Waits for one answer; null when it doesn't come. */
  const answer = (t: FromTv['t'], ms: number) =>
    new Promise<FromTv | null>((done) => {
      const late = setTimeout(() => done(null), ms);
      heard = (m) => {
        if (m.t !== t) return;
        clearTimeout(late);
        done(m);
      };
    });
  const hello = setInterval(() => void say(line, secret, 'to-tv', { t: 'hello' }), HELLO_MS);
  try {
    listen(line, secret, 'from-tv', (m) => heard(m as FromTv)).subscribe();
    // First of all that the television is there: a wrong code never opens a session.
    if (!(await answer('here', ANSWER_MS))) return 'notFound';
    clearInterval(hello);

    // Apart from this phone's own: each device renews its session by itself.
    const { data, error } = await apart('cp.for-tv').auth.signInWithPassword({ email, password });
    if (error) throw error;
    const entered = answer('done', ENTER_MS);
    await say(line, secret, 'to-tv', {
      t: 'session',
      access: data.session.access_token,
      refresh: data.session.refresh_token,
    });
    const end = await entered;
    return end?.t === 'done' && end.ok ? 'done' : 'failed';
  } finally {
    clearInterval(hello);
    void supabase.removeChannel(line);
  }
}
