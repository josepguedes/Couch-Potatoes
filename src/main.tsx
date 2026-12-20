import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { SetupNeeded } from '@/components/SetupNeeded';
import { missingEnv } from '@/lib/env';
import '@fontsource-variable/inter';
import '@/styles/index.css';

const root = createRoot(document.getElementById('root')!);

if (missingEnv.length > 0) {
  // Don't load the app (and Supabase client) without its configuration.
  root.render(<SetupNeeded missing={missingEnv} />);
} else {
  void import('@/app/App').then(({ App }) =>
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  );
}
