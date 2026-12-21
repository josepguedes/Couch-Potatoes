import { useCallback, useEffect, useState } from 'react';
import { addAttempt, NO_ATTEMPTS, secondsLeft, type Attempts } from './attempts';

function read(key: string): Attempts {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? 'null') as Attempts | null) ?? NO_ATTEMPTS;
  } catch {
    return NO_ATTEMPTS;
  }
}

function write(key: string, a: Attempts) {
  try {
    localStorage.setItem(key, JSON.stringify(a));
  } catch {
    /* storage blocked: the server's own limit still applies */
  }
}

/** `wait` is the seconds left before the form can be sent again (0 when it can). */
export function useAttemptLimit(name: 'login' | 'signup' | 'forgot' | 'code') {
  const key = `cp.attempts.${name}`;
  const [attempts, setAttempts] = useState(() => read(key));
  const [now, setNow] = useState(() => Date.now());
  const wait = secondsLeft(attempts, now);

  useEffect(() => {
    if (wait === 0) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [wait]);

  const save = useCallback(
    (a: Attempts) => {
      write(key, a);
      setAttempts(a);
      setNow(Date.now());
    },
    [key],
  );

  return {
    wait,
    count: () => save(addAttempt(read(key), Date.now())),
    reset: () => save(NO_ATTEMPTS),
  };
}
