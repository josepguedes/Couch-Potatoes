import { createContext, useContext } from 'react';
import type { Language } from '@/lib/database.types';
import { en, type MessageKey } from './en';
import { pt } from './pt';

export const messages: Record<Language, Record<MessageKey, string>> = { en, pt };

/** TMDB `language` param for each UI language. Region for providers/releases is always PT. */
export const tmdbLanguage: Record<Language, string> = { en: 'en-US', pt: 'pt-PT' };
export const TMDB_REGION = 'PT';

export function translate(
  lang: Language,
  key: MessageKey,
  vars?: Record<string, string | number>,
): string {
  const template = messages[lang][key] ?? en[key];
  return vars
    ? template.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`))
    : template;
}

export type I18nValue = {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
};

export const I18nContext = createContext<I18nValue | null>(null);

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside <I18nProvider>');
  return ctx;
}
