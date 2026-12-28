/**
 * The app installed on a television (tv/). The same pages a phone puts on a television
 * (TvPages), drawn by the same screen (public/tv.*), only here in one place: the app is behind,
 * unseen, and what is chosen with the remote goes straight to it.
 */
import qrcode from 'qrcode-generator';
import { useEffect, useEffectEvent, useMemo, useRef, useState, type FormEvent } from 'react';
import { PotatoLogo } from '@/components/PotatoLogo';
import { isMemberRole } from '@/features/admin/permissions';
import { useAuth } from '@/features/auth/auth-context';
import { authErrorKey } from '@/features/auth/errors';
import { markSignedIn } from '@/features/auth/sessionPolicy';
import { useAttemptLimit } from '@/features/auth/useAttemptLimit';
import { PlayerProvider } from '@/features/player/PlayerProvider';
import { useMyProfile } from '@/features/profiles/hooks';
import { ViewerProvider } from '@/features/viewers/ViewerProvider';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';
import { supabase } from '@/lib/supabase';
import type { FromTv, ToTv } from './protocol';
import { newCode, showCode, waitForPhone } from './link';
import { connectHere } from './tv';

declare global {
  interface Window {
    /** What public/tv.js talks to. */
    /** The keys of the remote a page doesn't get; false when they are of no use here. */
    cpKey?: (key: string) => boolean;
    cpTvApp?: { started: (obey: (m: ToTv) => void) => void; hear: (said: FromTv) => void };
    /** What the native app offers (tv/…/MainActivity.java). */
    CouchTV?: {
      ready: () => void;
      keyboard: () => void;
      fit?: (fit: string) => void;
      load: (url: string, startMs: number, audio: number) => void;
      play: () => void;
      pause: () => void;
      seek: (ms: number) => void;
      stop: () => void;
    };
    /** How Android's player is going; taken by whoever asked it to play. */
    cpNative?: (state: { event?: string; time: number; duration: number; moving: boolean }) => void;
  }
}

/** The screen is brought in once, however many times this is drawn. */
let screen: Promise<void> | null = null;
function openScreen(): Promise<void> {
  screen ??= fetch('/tv.html')
    .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then((html) => {
      const page = new DOMParser().parseFromString(html, 'text/html');
      page.querySelectorAll('script').forEach((s) => s.remove());
      return new Promise<void>((done, fail) => {
        window.cpTvApp = {
          hear: () => {},
          started: (obey) => {
            window.cpTvApp!.hear = connectHere(obey);
            done();
          },
        };
        document.body.append(...page.body.childNodes);
        const script = document.createElement('script');
        script.src = '/tv.js';
        script.charset = 'utf-8';
        script.onerror = () => fail(new Error('tv.js'));
        document.body.append(script);
      });
    });
  screen.catch(() => (screen = null));
  return screen;
}

export default function TvApp() {
  const { session, loading } = useAuth();
  const [styled, setStyled] = useState(false);
  useEffect(() => {
    document.documentElement.classList.add('tv-app');
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/tv.css';
    link.onload = link.onerror = () => {
      setStyled(true);
      window.CouchTV?.ready();
    };
    document.head.append(link);
    return () => link.remove();
  }, []);
  if (!styled) return null;
  if (loading) return <Splash />;
  if (session) return <Member />;
  // Signed in but the server can't be reached to renew it: not the same as signed out.
  return keptSession() ? <Unreachable /> : <Login />;
}

const keptSession = () => Object.keys(localStorage).some((k) => /^sb-.+-auth-token$/.test(k));

function Unreachable() {
  const { t } = useI18n();
  return <Splash text={t('error.network')} retry={() => window.location.reload()} />;
}

/** The mascot, with what there is to say under it. */
function Splash({ text, retry }: { text?: string; retry?: () => void }) {
  const { t } = useI18n();
  return (
    <div id="tv-login">
      <PotatoLogo className="cp-potato" />
      {text ? <p>{text}</p> : <i className="tv-wait" />}
      {retry && (
        <button type="button" autoFocus onClick={retry}>
          {t('common.retry')}
        </button>
      )}
    </div>
  );
}

function Member() {
  const { t } = useI18n();
  const { data: profile, isError, refetch } = useMyProfile();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const member = isMemberRole(profile?.role);
  useEffect(() => {
    if (!member) return;
    openScreen().then(
      () => setReady(true),
      () => setFailed(true),
    );
  }, [member, attempt]);

  if (isError && !profile) return <Splash text={t('error.network')} retry={() => void refetch()} />;
  if (failed)
    return (
      <Splash
        text={t('error.network')}
        retry={() => {
          setFailed(false);
          setAttempt((n) => n + 1);
        }}
      />
    );
  if (profile && !member)
    return (
      <Splash
        text={t(profile.role === 'pending' ? 'cast.waitApproval' : 'cast.noAccess')}
        retry={() => void refetch()}
      />
    );
  return (
    <>
      <Splash />
      {ready && (
        <ViewerProvider>
          <PlayerProvider>{null}</PlayerProvider>
        </ViewerProvider>
      )}
    </>
  );
}

const CODE_MS = 15 * 60_000;

/** With the phone, which already knows the password; or here, letter by letter. */
function Login() {
  const [byHand, setByHand] = useState(false);
  useEffect(() => {
    if (!byHand) return;
    window.cpKey = (key) => {
      if (key === 'back') setByHand(false);
      return key === 'back';
    };
    return () => {
      delete window.cpKey;
    };
  }, [byHand]);
  return byHand ? (
    <PasswordLogin onBack={() => setByHand(false)} />
  ) : (
    <PhoneLogin onByHand={() => setByHand(true)} />
  );
}

function PhoneLogin({ onByHand }: { onByHand: () => void }) {
  const { t } = useI18n();
  const [code, setCode] = useState(newCode);
  useEffect(() => {
    const id = setInterval(() => setCode(newCode()), CODE_MS);
    return () => clearInterval(id);
  }, []);
  useEffect(
    () =>
      waitForPhone(code, async (access_token, refresh_token) => {
        // Before the session is known, which takes this page away.
        markSignedIn();
        const { error } = await supabase.auth.setSession({ access_token, refresh_token });
        return !error;
      }),
    [code],
  );
  // The only thing to press here: OK is for it, wherever the focus is.
  const ok = useEffectEvent((e: globalThis.KeyboardEvent) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    onByHand();
  });
  useEffect(() => {
    const press = (e: globalThis.KeyboardEvent) => ok(e);
    document.addEventListener('keydown', press);
    return () => document.removeEventListener('keydown', press);
  }, []);
  const address = `${window.location.host}/tv-link`;
  const { path, size } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(`${window.location.origin}/tv-link?c=${code}`);
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
    return { path: d, size: n };
  }, [code]);
  return (
    <div id="tv-login">
      <h1>{t('tvlink.tvTitle')}</h1>
      <div className="tv-pair">
        <svg className="tv-qr" viewBox={`-3 -3 ${size + 6} ${size + 6}`} role="img" aria-label="QR">
          <path d={path} fill="#0c0a09" shapeRendering="crispEdges" />
        </svg>
        <div>
          <p>{t('tvlink.tvScan')}</p>
          <p>
            {t('tvlink.tvOr')} <b>{address}</b>
          </p>
          <strong>{showCode(code)}</strong>
          <button type="button" className="lit" onClick={onByHand}>
            {t('tvlink.tvByHand')}
          </button>
        </div>
      </div>
    </div>
  );
}

function PasswordLogin({ onBack }: { onBack: () => void }) {
  const { t } = useI18n();
  const form = useRef<HTMLFormElement>(null);
  const limit = useAttemptLimit('login');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<MessageKey | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const data = new FormData(form.current!);
    const email = String(data.get('email')).trim();
    const password = String(data.get('password'));
    if (busy || limit.wait > 0 || !email || !password) return;
    setBusy(true);
    setProblem(null);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      limit.reset();
      markSignedIn();
    } catch (err) {
      limit.count();
      setProblem(authErrorKey(err));
      setBusy(false);
    }
  };

  // The arrows go from one field to the next; OK on an empty one brings the keyboard back.
  const move = useEffectEvent((e: KeyboardEvent) => {
    const fields = [...(form.current?.elements ?? [])] as HTMLElement[];
    const at = fields.indexOf(document.activeElement as HTMLElement);
    const here = fields[at];
    const to =
      e.key === 'ArrowDown'
        ? at + 1
        : e.key === 'ArrowUp'
          ? at - 1
          : e.key === 'Enter' && here instanceof HTMLInputElement
            ? here.value
              ? at + 1
              : at
            : null;
    if (to === null) return;
    e.preventDefault();
    fields[Math.max(0, Math.min(fields.length - 1, to))]?.focus();
    if (to === at) window.CouchTV?.keyboard();
  });
  // Of the whole page: with the light on none of them, the arrows still bring it back.
  useEffect(() => {
    const hear = (e: KeyboardEvent) => move(e);
    document.addEventListener('keydown', hear);
    return () => document.removeEventListener('keydown', hear);
  }, []);

  return (
    <div id="tv-login" className="by-hand">
      <PotatoLogo />
      <h1>{t('auth.login.title')}</h1>
      {limit.wait > 0 ? (
        <p role="alert">{t('auth.error.locked', { seconds: limit.wait })}</p>
      ) : (
        problem && <p role="alert">{t(problem)}</p>
      )}
      <form ref={form} onSubmit={(e) => void submit(e)}>
        <input
          name="email"
          type="email"
          autoFocus
          autoComplete="email"
          autoCapitalize="none"
          aria-label={t('auth.email')}
          placeholder={t('auth.email')}
          onFocus={() => window.CouchTV?.keyboard()}
        />
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          aria-label={t('auth.password')}
          placeholder={t('auth.password')}
          onFocus={() => window.CouchTV?.keyboard()}
        />
        <button type="submit" disabled={busy}>
          {t(busy ? 'common.loading' : 'auth.login.submit')}
        </button>
        <button type="button" className="tv-back" onClick={onBack}>
          {t('tvlink.tvBack')}
        </button>
      </form>
    </div>
  );
}
