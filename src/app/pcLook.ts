import '@fontsource-variable/instrument-sans/standard.css';
import { useLayoutEffect } from 'react';
import { onPhone } from '@/lib/phone';

/** Gives the app its look on a computer (`.pc-app` in index.css); the website keeps its own. */
export function usePcLook() {
  useLayoutEffect(() => {
    if (onPhone) return;
    const root = document.documentElement;
    root.classList.add('pc-app');
    return () => root.classList.remove('pc-app');
  }, []);
}
