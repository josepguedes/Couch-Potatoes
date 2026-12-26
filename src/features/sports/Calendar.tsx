import { useState } from 'react';
import { Segments } from '@/components/ui/Segments';
import { useI18n } from '@/i18n/i18n';
import { byDay, COMPETITIONS, type Fixture } from './schedule';

/** The coming matches: one sport at a time, a block for each day. */
export function Calendar({
  fixtures,
  nameOf,
}: {
  fixtures: Fixture[];
  nameOf: (sport: string) => string;
}) {
  const { t, lang } = useI18n();
  const [picked, setPicked] = useState<string | null>(null);
  // Football first, as everywhere; only those with something ahead.
  const sports = Object.keys(COMPETITIONS).filter((s) => fixtures.some((f) => f.sport === s));
  const sport = picked && sports.includes(picked) ? picked : sports[0];
  const locale = lang === 'pt' ? 'pt-PT' : 'en-GB';
  const today = new Date().setHours(0, 0, 0, 0);
  const dayName = (day: number) => {
    const ahead = Math.round((day - today) / 86_400_000);
    if (ahead === 0) return t('sports.today');
    if (ahead === 1) return t('sports.tomorrow');
    return new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(day);
  };
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="flex flex-col gap-8">
      {sports.length > 1 && (
        <div className="max-w-full [scrollbar-width:none] self-start overflow-x-auto">
          <Segments
            label={t('nav.sports')}
            value={sport!}
            onPick={setPicked}
            options={sports.map((s) => ({ id: s, label: nameOf(s) }))}
          />
        </div>
      )}
      {byDay(fixtures.filter((f) => f.sport === sport)).map(({ day, fixtures: matches }) => (
        <section key={day}>
          <h2 className="mb-3 text-xl font-semibold tracking-[-0.02em] first-letter:uppercase">
            {dayName(day)}
          </h2>
          <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {matches.map((f) => (
              <li key={f.id} className="bg-text/[0.06] flex items-center gap-4 rounded-2xl p-4">
                <time
                  dateTime={new Date(f.start).toISOString()}
                  className="w-14 shrink-0 text-lg font-semibold tabular-nums"
                >
                  {time.format(f.start)}
                </time>
                <div className="min-w-0 flex-1">
                  {f.teams.length ? (
                    f.teams.map((team) => (
                      <p key={team.name} className="flex items-center gap-2 py-0.5 font-semibold">
                        {team.logo ? (
                          <img src={team.logo} alt="" loading="lazy" className="size-5 shrink-0" />
                        ) : (
                          <span className="size-5 shrink-0" />
                        )}
                        <span className="truncate">{team.name}</span>
                      </p>
                    ))
                  ) : (
                    <p className="line-clamp-2 font-semibold">{f.name}</p>
                  )}
                  <p className="text-muted mt-1 truncate text-xs">{f.league}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
