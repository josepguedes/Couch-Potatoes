import { useEffect, useState } from 'react';
import { useI18n } from '@/i18n/i18n';
import { timeUntil } from './release';

/** Live "12d 03h 41m 09s" until a release date. `compact` drops the seconds (poster badges). */
export function Countdown({ date, compact = false }: { date: string; compact?: boolean }) {
  const { t } = useI18n();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), compact ? 30_000 : 1000);
    return () => clearInterval(id);
  }, [compact]);

  const { days, hours, minutes, seconds, done } = timeUntil(date, now);
  if (done) return <span>{t('comingSoon.today')}</span>;
  const pad = (n: number) => String(n).padStart(2, '0');
  const parts = [
    ...(days > 0 ? [`${days}${t('comingSoon.unit.d')}`] : []),
    `${pad(hours)}${t('comingSoon.unit.h')}`,
    `${pad(minutes)}${t('comingSoon.unit.m')}`,
    ...(compact ? [] : [`${pad(seconds)}${t('comingSoon.unit.s')}`]),
  ];
  return <span className="tabular-nums">{parts.join(' ')}</span>;
}
