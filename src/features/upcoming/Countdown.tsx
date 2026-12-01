import { useEffect, useState } from 'react';
import { useI18n } from '@/i18n/i18n';
import { timeUntil } from './release';

/** Live "12d 03h 41m 09s" until a release date. `compact` drops the seconds (poster badges). */
export function Countdown({
  date,
  compact = false,
  tiles = false,
}: {
  date: string;
  compact?: boolean;
  /** Big number over a small unit label, one tile per unit (the Watch button's coming-soon card). */
  tiles?: boolean;
}) {
  const { t } = useI18n();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), compact ? 30_000 : 1000);
    return () => clearInterval(id);
  }, [compact]);

  const { days, hours, minutes, seconds, done } = timeUntil(date, now);
  if (done) return <span>{t('comingSoon.today')}</span>;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (tiles) {
    const units = [
      ...(days > 0 ? [[String(days), 'd'] as const] : []),
      [pad(hours), 'h'] as const,
      [pad(minutes), 'm'] as const,
      [pad(seconds), 's'] as const,
    ];
    return (
      <span className="flex items-start gap-3 tabular-nums sm:gap-4">
        {units.map(([value, unit]) => (
          <span key={unit} className="flex flex-col items-center gap-1">
            <span className="text-3xl leading-none font-semibold tracking-tight text-white sm:text-4xl">
              {value}
            </span>
            <span className="text-muted text-[10px] font-medium tracking-[0.2em] uppercase">
              {t(`comingSoon.unit.${unit}` as const)}
            </span>
          </span>
        ))}
      </span>
    );
  }
  const parts = [
    ...(days > 0 ? [`${days}${t('comingSoon.unit.d')}`] : []),
    `${pad(hours)}${t('comingSoon.unit.h')}`,
    `${pad(minutes)}${t('comingSoon.unit.m')}`,
    ...(compact ? [] : [`${pad(seconds)}${t('comingSoon.unit.s')}`]),
  ];
  return <span className="tabular-nums">{parts.join(' ')}</span>;
}
