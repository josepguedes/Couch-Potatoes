import '@fontsource-variable/instrument-sans/standard.css';
import { useLayoutEffect } from 'react';

/** Gives the app its look, on a computer and on a phone (`.pc-app` in index.css); the website keeps its own. */
export function usePcLook() {
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.add('pc-app');
    return () => root.classList.remove('pc-app');
  }, []);
}
