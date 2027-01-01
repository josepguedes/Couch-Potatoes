/*
 * The addon lists, under a game, channels that have nothing to do with it (`SKY SPORTS F1` under
 * a darts match, `GOLF CHANNEL` under a basketball game). A channel that names its sport is
 * left out when that sport is not the game's. One that names none (`TSN 1`, `SKY SPORTS MAIN
 * EVENT`) can carry anything and stays.
 */
const SPORTS: { sport: string; channel: RegExp; game: RegExp }[] = [
  {
    sport: 'Motorsport',
    channel:
      /\b(f1|formula|racing|motogp|moto\s?gp|nascar|indycar|motorsport|motor\s?vision|superbike)\b/i,
    game: /\b(f1|formula|grand prix|motogp|nascar|indycar|superbike|rally)\b/i,
  },
  { sport: 'Golf', channel: /\bgolf\b/i, game: /\b(golf|pga|masters|open championship)\b/i },
  { sport: 'Cricket', channel: /\bcricket\b/i, game: /\b(cricket|ipl|test match)\b/i },
  { sport: 'Darts', channel: /\bdarts?\b/i, game: /\b(darts?|pdc)\b/i },
  { sport: 'Tennis', channel: /\btennis\b/i, game: /\b(tennis|atp|wta|open|masters)\b/i },
  { sport: 'American Football', channel: /\bnfl\b/i, game: /\b(nfl|super bowl)\b/i },
  { sport: 'Basketball', channel: /\b(nba|basket(ball)?)\b/i, game: /\b(nba|basket)/i },
  { sport: 'Baseball', channel: /\b(mlb|baseball)\b/i, game: /\b(mlb|baseball)\b/i },
  { sport: 'Hockey', channel: /\b(nhl|hockey)\b/i, game: /\b(nhl|hockey)\b/i },
  { sport: 'Rugby', channel: /\brugby\b/i, game: /\b(rugby|six nations)\b/i },
  { sport: 'Fight', channel: /\b(ufc|boxing|fight|wwe|mma)\b/i, game: /\b(ufc|boxing|mma|wwe)\b/i },
  {
    sport: 'Football',
    channel: /\b(football|soccer|premier league|laliga|la liga|bundesliga|serie a)\b/i,
    game: /./,
  },
];

/** Whether a source's channel is of a sport other than the game's (so not showing it). */
export function isOtherSport(
  s: { name: string | null; title: string | null },
  sport: string | undefined,
  game: string,
): boolean {
  const text = `${s.name ?? ''} ${s.title ?? ''}`;
  return SPORTS.some((k) => {
    if (!k.channel.test(text)) return false;
    // `American Football` is not `Football`: only the sport of the same name, or a game that
    // names it (a darts final on an unknown `Sports` shelf).
    if (sport === k.sport) return false;
    if (k.sport === 'Football') return sport !== undefined && sport !== 'Sports';
    return !k.game.test(game);
  });
}
