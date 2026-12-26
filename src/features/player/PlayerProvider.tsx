import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { PlayerContext, type PlayRequest } from './context';
import { piece } from '@/lib/chunks';
import { isConnected, stopOnTv, useTv } from '@/features/cast/tv';
import { setWatching } from '@/features/online/live';
import { inTvApp } from '@/lib/desktop';
import { pictureName } from '@/features/online/online';
import { ReleaseGate } from './ReleaseGate';
import { StreamGate } from './StreamGate';

// The player (and hls.js) only downloads the first time someone presses Play.
const Player = lazy(piece(() => import('./Player').then((m) => ({ default: m.Player }))));

/** What the television shows between films, only fetched once there is one. */
const TvPages = lazy(piece(() => import('@/features/cast/TvPages')));

export function PlayerProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<PlayRequest | null>(null);
  const [session, setSession] = useState(0);
  // Counted from when it was chosen, also after going to a television.
  const [since, setSince] = useState(0);

  const play = useCallback((req: PlayRequest) => {
    setRequest(req);
    setSession((n) => n + 1);
    setSince(Date.now());
  }, []);
  const close = useCallback(() => setRequest(null), []);
  // The player covers everything: the decorations behind it stop while it is open.
  const playing = request !== null;
  useEffect(() => {
    document.documentElement.classList.toggle('cp-playing', playing);
    return () => document.documentElement.classList.remove('cp-playing');
  }, [playing]);
  const onTv = isConnected(useTv());
  useEffect(() => {
    if (!playing) stopOnTv();
  }, [playing]);
  // The back office shows who is watching what.
  useEffect(() => {
    if (!request) return;
    setWatching({
      kind: request.kind,
      id: request.tmdbId,
      title: request.title,
      season: request.season,
      episode: request.episode,
      picture: pictureName(request.backdrop),
      // In the app of the television it is where one is already.
      onTv: onTv && !inTvApp,
      since,
    });
    return () => setWatching(null);
  }, [request, onTv, since]);
  const api = useMemo(() => ({ play, close }), [play, close]);

  return (
    <PlayerContext.Provider value={api}>
      {children}
      {onTv && (
        <Suspense fallback={null}>
          <TvPages request={request} />
        </Suspense>
      )}
      {request && (
        <Suspense fallback={<div className="fixed inset-0 z-[100] bg-black" />}>
          <ReleaseGate key={session} request={request} onClose={close}>
            <StreamGate onClose={close}>
              <Player request={request} onClose={close} onPlay={play} />
            </StreamGate>
          </ReleaseGate>
        </Suspense>
      )}
    </PlayerContext.Provider>
  );
}
