import { useEffect } from 'react';
import { setServerTheme } from '@/features/christmas/christmas';
import { useSiteThemes } from './hooks';

/** Keeps the live site in step with the saved theme settings. Mounted once, at the top. */
export function ThemeSync() {
  const { data } = useSiteThemes();
  const christmas = data?.find((th) => th.id === 'christmas');
  const mode = christmas?.mode;
  const snow = christmas?.snow;
  useEffect(() => {
    if (mode !== undefined && snow !== undefined) setServerTheme({ mode, snow });
  }, [mode, snow]);
  return null;
}
