import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Language } from '@/lib/database.types';
import { inTvApp } from '@/lib/desktop';
import { I18nContext, translate, type I18nValue } from './i18n';

const STORAGE_KEY = 'cp.lang';

function initialLanguage(): Language {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'pt') return saved;
  } catch {
    // storage unavailable (private mode etc.) — fall through to default
  }
  // Nobody looks for a language setting with a remote: the television's own.
  return inTvApp && /^pt/i.test(navigator.language) ? 'pt' : 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(initialLanguage);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang === 'pt' ? 'pt-PT' : 'en';
  }, [lang]);

  const value = useMemo<I18nValue>(
    () => ({ lang, setLang, t: (key, vars) => translate(lang, key, vars) }),
    [lang, setLang],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
