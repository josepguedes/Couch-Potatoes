import { useState } from 'react';
import { useI18n } from '@/i18n/i18n';
import { broadcastersOf } from './broadcasters';
import { isOver } from './events';
import { isFavourite, isPicked } from './preferences';
import { byDay, COMPETITIONS, type Fixture } from './schedule';
import { useNow } from './useNow';

/** How long before the start a match is marked as about to begin. */
const SOON_MS = 30 * 60_000;

const chip =
  'bg-text/[0.07] hover:bg-text/15 aria-pressed:bg-accent aria-pressed:text-bg h-9 shrink-0 rounded-full px-4 text-sm font-semibold whitespace-nowrap transition-colors';

/** One league after the other, in the order of the competitions; each keeps its matches by time. */
function byLeague(fixtures: Fixture[]): { league: string; fixtures: Fixture[] }[] {
  const order = Object.values(COMPETITIONS).flat();
  const rank = (f: Fixture) => {
    const i = order.indexOf(f.competition);
    return i < 0 ? order.length : i;
  };
  const leagues = new Map<string, Fixture[]>();
  for (const f of [...fixtures].sort((a, b) => rank(a) - rank(b) || a.start - b.start))
    leagues.set(f.league, [...(leagues.get(f.league) ?? []), f]);
  return [...leagues].map(([league, found]) => ({ league, fixtures: found }));
}

/**
 * The coming matches: pick a sport (or only your own matches), pick a day, and read the matches
 * of it as a list, one line each: when, who plays, where to watch, follow.
 */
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
  const mineCount = fixtures.filter((f) => isPicked(games, f.id)).length;
  const locale = lang === 'pt' ? 'pt-PT' : 'en-GB';
  const today = new Date(now).setHours(0, 0, 0, 0);
  const days = byDay(
    fixtures.filter((f) => (onlyMine ? isPicked(games, f.id) : f.sport === sport)),
  );
  // The day picked, while it has matches of this sport; or else today or the first after it.
  const day = days.some((d) => d.day === pickedDay)
    ? pickedDay
    : (days.find((d) => d.day >= today) ?? days[0])?.day;
  const listed = onlyMine ? days : days.filter((d) => d.day === day);

  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' });
  const date = new Intl.DateTimeFormat(locale, { day: 'numeric' });
  const month = new Intl.DateTimeFormat(locale, { month: 'short' });
  const full = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' });
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });
  const dayName = (d: number) => {
    const ahead = Math.round((d - today) / 86_400_000);
    if (ahead === 0) return t('sports.today');
    if (ahead === 1) return t('sports.tomorrow');
    return full.format(d);
  };
  const scroller = 'flex gap-2 overflow-x-auto [scrollbar-width:none]';

  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <div className={scroller} role="group" aria-label={t('nav.sports')}>
        {mineCount > 0 && (
          <button
            type="button"
            aria-pressed={onlyMine}
            onClick={() => setOnlyMine(!onlyMine)}
            className={chip}
          >
            ★ {t('sports.myGames')} · {mineCount}
          </button>
        )}
        {sports.length > 1 &&
          sports.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={!onlyMine && s === sport}
              onClick={() => {
                setPicked(s);
                setOnlyMine(false);
              }}
              className={chip}
            >
              {nameOf(s)}
            </button>
          ))}
      </div>

      {!onlyMine && days.length > 1 && (
        <div
          className={`${scroller} -mx-1 px-1 pb-1`}
          role="group"
          aria-label={t('sports.upcoming')}
        >
          {days.map((d, i) => (
            <button
              key={d.day}
              type="button"
              aria-pressed={d.day === day}
              aria-label={`${full.format(d.day)}, ${t('sports.games', { n: d.fixtures.length })}`}
              onClick={() => setPickedDay(d.day)}
              className="bg-text/[0.06] hover:bg-text/10 aria-pressed:bg-accent aria-pressed:text-bg flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl transition-colors"
            >
              <span className="text-xs font-semibold uppercase opacity-70">
                {d.day === today ? t('sports.today') : weekday.format(d.day)}
              </span>
              <span className="text-xl leading-tight font-bold tabular-nums">
                {date.format(d.day)}
              </span>
              <span className="text-[10px] font-semibold uppercase opacity-70">
                {i === 0 || new Date(d.day).getDate() === 1 ? month.format(d.day) : '\u00a0'}
              </span>
            </button>
          ))}
        </div>
      )}

      {!listed.length && <p className="text-muted py-8 text-sm">{t('sports.noGames')}</p>}
      {listed.map(({ day: d, fixtures: matches }) => (
        <section key={d}>
          <h2 className="mb-3 flex items-baseline gap-3 text-xl font-semibold tracking-[-0.02em] first-letter:uppercase">
            {dayName(d)}
            <span className="text-muted text-sm font-medium">
              {t('sports.games', { n: matches.length })}
            </span>
          </h2>
          <div className="flex flex-col gap-5">
            {byLeague(matches).map(({ league, fixtures: inLeague }) => (
              <div key={league}>
                <h3 className="text-muted mb-2 px-1 text-sm font-semibold tracking-wide uppercase">
                  {league}
                </h3>
                <ul className="bg-text/[0.05] divide-text/10 divide-y overflow-hidden rounded-2xl">
                  {inLeague.map((f) => {
                    // Over, being played, or about to start: a game that began is not "starting soon".
                    const over = isOver(f, now);
                    const soon = f.start > now && f.start - now <= SOON_MS;
                    const playing = !over && f.start <= now;
                    const on = broadcastersOf(f);
                    const following = isPicked(games, f.id);
                    return (
                      <li key={f.id} className="flex items-center gap-4 p-4">
                        <div className="w-14 shrink-0 text-center">
                          <time
                            dateTime={new Date(f.start).toISOString()}
                            className="block text-lg font-semibold tabular-nums"
                          >
                            {time.format(f.start)}
                          </time>
                          {(over || playing || soon) && (
                            <span
                              className={`text-[10px] font-bold uppercase ${over ? 'text-muted' : 'text-accent'}`}
                            >
                              {t(over ? 'sports.over' : playing ? 'sports.playing' : 'sports.soon')}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          {f.teams.length ? (
                            f.teams.map((team) => {
                              const fav = isFavourite(teams, f.sport, team.name);
                              return (
                                <p
                                  key={team.name}
                                  className="flex items-center gap-2 py-0.5 font-semibold"
                                >
                                  {team.logo ? (
                                    <img
                                      src={team.logo}
                                      alt=""
                                      loading="lazy"
                                      className="size-5 shrink-0 object-contain"
                                    />
                                  ) : (
                                    <span className="size-5 shrink-0" />
                                  )}
                                  <span className="truncate">{team.name}</span>
                                  <button
                                    type="button"
                                    aria-pressed={fav}
                                    aria-label={t('sports.favourite', { team: team.name })}
                                    title={t('sports.favourite', { team: team.name })}
                                    onClick={() => onTeam(f.sport, team.name)}
                                    className={`shrink-0 px-1 text-sm ${fav ? 'text-accent' : 'text-muted/50 hover:text-muted'}`}
                                  >
                                    {fav ? '★' : '☆'}
                                  </button>
                                </p>
                              );
                            })
                          ) : (
                            <p className="line-clamp-2 font-semibold">{f.name}</p>
                          )}
                          <p className="text-muted mt-1 truncate text-xs">
                            {on.length > 0 && (
                              <>
                                {t('sports.whereToWatch')}{' '}
                                {on.map((b, i) => (
                                  <span key={b.name}>
                                    {i > 0 && ', '}
                                    <a
                                      href={b.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="underline"
                                    >
                                      {b.name}
                                    </a>
                                  </span>
                                ))}
                              </>
                            )}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-pressed={following}
                          aria-label={t('sports.followGame', { game: f.name })}
                          title={t('sports.followGame', { game: f.name })}
                          onClick={() => onGame(f)}
                          className="bg-text/[0.07] hover:bg-text/15 aria-pressed:bg-accent aria-pressed:text-bg h-9 shrink-0 rounded-full px-4 text-xs font-semibold transition-colors"
                        >
                          {t(following ? 'sports.following' : 'sports.follow')}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
