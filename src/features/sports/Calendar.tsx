import { useEffect, useState } from 'react';
import { Segments } from '@/components/ui/Segments';
import { useI18n } from '@/i18n/i18n';
import { broadcastersOf } from './broadcasters';
import { isFavourite, isPicked } from './preferences';
import { byDay, COMPETITIONS, weeksAhead, type Fixture } from './schedule';

/** How long before the start a match is marked as about to begin. */
const SOON_MS = 30 * 60_000;

/** The time now, told again every half minute. */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** The coming matches: one sport at a time and the day picked, or all those of the viewer. */
export function Calendar({
  fixtures,
  nameOf,
  teams,
  onTeam,
  games,
  onGame,
}: {
  fixtures: Fixture[];
  nameOf: (sport: string) => string;
  /** Favourite teams, as `teamKey` names them. */
  teams: string[];
  onTeam: (sport: string, team: string) => void;
  /** Matches the viewer picked. */
  games: string[];
  onGame: (fixture: Fixture) => void;
}) {
  const { t, lang } = useI18n();
  const [picked, setPicked] = useState<string | null>(null);
  const [pickedDay, setPickedDay] = useState<number | null>(null);
  const [onlyMine, setOnlyMine] = useState(false);
  const now = useNow();
  // Football first, as everywhere; only those with something ahead.
  const sports = Object.keys(COMPETITIONS).filter((s) => fixtures.some((f) => f.sport === s));
  const sport = picked && sports.includes(picked) ? picked : sports[0];
  const locale = lang === 'pt' ? 'pt-PT' : 'en-GB';
  const today = new Date(now).setHours(0, 0, 0, 0);
  const days = byDay(
    fixtures.filter((f) => (onlyMine ? isPicked(games, f.id) : f.sport === sport)),
  );
  // The day picked, while it has matches of this sport; or else the first that does.
  const day = days.some((d) => d.day === pickedDay) ? pickedDay : days[0]?.day;
  const listed = onlyMine ? days : days.filter((d) => d.day === day);
  const weeks = weeksAhead(now);
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' });
  const date = new Intl.DateTimeFormat(locale, { day: 'numeric' });
  const month = new Intl.DateTimeFormat(locale, { month: 'short' });
  const full = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' });
  const dayName = (day: number) => {
    const ahead = Math.round((day - today) / 86_400_000);
    if (ahead === 0) return t('sports.today');
    if (ahead === 1) return t('sports.tomorrow');
    return full.format(day);
  };
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="flex flex-col gap-8">
      <button
        type="button"
        aria-pressed={onlyMine}
        onClick={() => setOnlyMine(!onlyMine)}
        className="bg-text/[0.07] hover:bg-text/15 aria-pressed:bg-accent aria-pressed:text-bg h-10 self-start rounded-full px-5 text-sm font-semibold transition-colors"
      >
        {t('sports.myGames')}
      </button>
      {!onlyMine && sports.length > 1 && (
        <div className="max-w-full [scrollbar-width:none] self-start overflow-x-auto">
          <Segments
            label={t('nav.sports')}
            value={sport!}
            onPick={setPicked}
            options={sports.map((s) => ({ id: s, label: nameOf(s) }))}
          />
        </div>
      )}
      {!onlyMine && (
        <div className="grid max-w-3xl grid-cols-7 gap-1 sm:gap-2">
          {weeks.slice(0, 7).map((d) => (
            <span key={d} aria-hidden className="text-muted text-center text-xs font-semibold">
              {weekday.format(d)}
            </span>
          ))}
          {weeks.map((d, i) => {
            const count = days.find((x) => x.day === d)?.fixtures.length ?? 0;
            return (
              <button
                key={d}
                type="button"
                disabled={!count}
                aria-pressed={d === day}
                aria-current={d === today ? 'date' : undefined}
                aria-label={`${full.format(d)}, ${t('sports.games', { n: count })}`}
                onClick={() => setPickedDay(d)}
                className={`flex h-14 flex-col items-center justify-center rounded-xl border text-sm font-semibold tabular-nums transition-colors sm:h-16 ${
                  d === day
                    ? 'border-accent bg-accent/15'
                    : 'bg-text/[0.05] enabled:hover:bg-text/10 border-transparent disabled:opacity-35'
                } ${d === today ? 'text-accent' : ''}`}
              >
                <span>
                  {date.format(d)}
                  {(i === 0 || new Date(d).getDate() === 1) && (
                    <span className="text-muted ml-1 text-xs">{month.format(d)}</span>
                  )}
                </span>
                {count > 0 && <span className="text-muted text-xs">{count}</span>}
              </button>
            );
          })}
        </div>
      )}
      {!listed.length && <p className="text-muted py-8 text-sm">{t('sports.noGames')}</p>}
      {listed.map(({ day, fixtures: matches }) => (
        <section key={day}>
          <h2 className="mb-3 text-xl font-semibold tracking-[-0.02em] first-letter:uppercase">
            {dayName(day)}
          </h2>
          <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {matches.map((f) => (
              <li
                key={f.id}
                className={`bg-text/[0.06] flex items-center gap-4 rounded-2xl border p-4 ${
                  f.teams.some((team) => isFavourite(teams, f.sport, team.name))
                    ? 'border-accent'
                    : 'border-transparent'
                }`}
              >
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
                        <button
                          type="button"
                          aria-pressed={isFavourite(teams, f.sport, team.name)}
                          aria-label={t('sports.favourite', { team: team.name })}
                          title={t('sports.favourite', { team: team.name })}
                          onClick={() => onTeam(f.sport, team.name)}
                          className="text-muted aria-pressed:text-accent ml-auto shrink-0 px-1"
                        >
                          {isFavourite(teams, f.sport, team.name) ? '★' : '☆'}
                        </button>
                      </p>
                    ))
                  ) : (
                    <p className="line-clamp-2 font-semibold">{f.name}</p>
                  )}
                  <p className="text-muted mt-1 truncate text-xs">{f.league}</p>
                  <button
                    type="button"
                    aria-pressed={isPicked(games, f.id)}
                    aria-label={t('sports.followGame', { game: f.name })}
                    onClick={() => onGame(f)}
                    className="bg-text/[0.07] hover:bg-text/15 aria-pressed:bg-accent aria-pressed:text-bg mt-2 h-8 rounded-full px-4 text-xs font-semibold transition-colors"
                  >
                    {t(isPicked(games, f.id) ? 'sports.following' : 'sports.follow')}
                  </button>
                  {f.start - now <= SOON_MS && (
                    <p className="text-accent mt-1 text-xs font-bold">{t('sports.soon')}</p>
                  )}
                  {broadcastersOf(f).length > 0 && (
                    <p className="text-muted mt-1 text-xs">
                      {t('sports.whereToWatch')}{' '}
                      {broadcastersOf(f).map((b, i) => (
                        <span key={b.name}>
                          {i > 0 && ' · '}
                          <a href={b.url} target="_blank" rel="noreferrer" className="underline">
                            {b.name}
                          </a>
                        </span>
                      ))}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
