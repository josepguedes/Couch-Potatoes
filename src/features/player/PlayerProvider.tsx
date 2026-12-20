import { lazy, Suspense, useCallback, useMemo, useState, type ReactNode } from 'react';
import { PlayerContext, type PlayRequest } from './context';
import { ReleaseGate } from './ReleaseGate';
import { StreamGate } from './StreamGate';

// The player (and hls.js) only downloads the first time someone presses Play.
const Player = lazy(() => import('./Player').then((m) => ({ default: m.Player })));

export function PlayerProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<PlayRequest | null>(null);
  const [session, setSession] = useState(0);

  const play = useCallback((req: PlayRequest) => {
    setRequest(req);
    setSession((n) => n + 1);
  }, []);
  const close = useCallback(() => setRequest(null), []);
  const api = useMemo(() => ({ play, close }), [play, close]);

  return (
    <PlayerContext.Provider value={api}>
      {children}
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
