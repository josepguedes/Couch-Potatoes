import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { SetupNeeded } from '@/components/SetupNeeded';
import { missingEnv } from '@/lib/env';
import { inDesktopApp, inMobileApp, inTvApp } from '@/lib/desktop';
import { watchIdle } from '@/lib/idle';
import { piece, watchForUpdate } from '@/lib/chunks';
import { markPhone } from '@/lib/phone';
import '@fontsource-variable/inter';
import '@/styles/index.css';

watchIdle();
markPhone();
if (import.meta.env.PROD) watchForUpdate();

// Installable as an app on the phone (the desktop app already is one).
if (
  'serviceWorker' in navigator &&
  import.meta.env.PROD &&
  !inDesktopApp &&
  !inMobileApp &&
  !inTvApp
)
  window.addEventListener(
    'load',
    () => void navigator.serviceWorker.register('/sw.js').catch(() => {}),
  );

const root = createRoot(document.getElementById('root')!);

if (missingEnv.length > 0) {
  // Don't load the app (and Supabase client) without its configuration.
  root.render(<SetupNeeded missing={missingEnv} />);
} else {
  void piece(() => import('@/app/App'))().then(({ App }) =>
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  );
}
