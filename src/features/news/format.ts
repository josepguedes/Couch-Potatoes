import { useMemo } from 'react';
import { useNow } from '@/lib/clock';
import { useI18n } from '@/i18n/i18n';

/** "12 minutes ago" / "há 3 horas", in the app's language. */
export function useAgo() {
  const { lang } = useI18n();
  const rtf = useMemo(() => new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }), [lang]);
  return (iso: string | number, now = Date.now()) => {
    const mins = Math.round((now - new Date(iso).getTime()) / 60_000);
    if (mins < 1) return rtf.format(0, 'second'); // "now"
    if (mins < 60) return rtf.format(-mins, 'minute');
    if (mins < 60 * 24) return rtf.format(-Math.round(mins / 60), 'hour');
    return rtf.format(-Math.round(mins / 1440), 'day');
  };
}

export { useNow };
