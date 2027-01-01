/*
 * The competitions of the calendar and who holds their rights in Portugal, season 2026/27.
 * Rights change every season: check these each summer.
 * Source: https://eco.sapo.pt/2026/08/29/onde-ver-o-que-o-mapa-do-desporto-nos-ecras-para-a-epoca-2026-27/
 */
import type { Fixture } from './schedule';

export type Broadcaster = { name: string; url: string };

const SPORT_TV: Broadcaster = { name: 'Sport TV', url: 'https://www.sporttv.pt' };
const DAZN: Broadcaster = { name: 'DAZN', url: 'https://www.dazn.com/pt-PT' };
const BTV: Broadcaster = { name: 'Benfica TV', url: 'https://www.slbenfica.com' };
const TVI: Broadcaster = { name: 'TVI / V+', url: 'https://tvi.iol.pt' };

/** By the schedule's id of each competition. One with no known holder has an empty list. */
const BY_COMPETITION: Record<string, { name: string; on: Broadcaster[] }> = {
  'soccer/por.1': { name: 'Liga Portugal', on: [SPORT_TV] },
  'soccer/uefa.champions': { name: 'Champions League', on: [SPORT_TV, DAZN] },
  'soccer/uefa.europa': { name: 'Europa League', on: [SPORT_TV, DAZN] },
  'soccer/eng.1': { name: 'Premier League', on: [DAZN] },
  'soccer/esp.1': { name: 'La Liga', on: [DAZN] },
  'soccer/ita.1': { name: 'Serie A', on: [SPORT_TV] },
  'soccer/ger.1': { name: 'Bundesliga', on: [DAZN] },
  'soccer/fra.1': { name: 'Ligue 1', on: [SPORT_TV] },
  // Their games are placed by the Sport TV guide, which lists them: no rights to go by.
  'soccer/eng.2': { name: 'EFL Championship', on: [SPORT_TV, DAZN] },
  'soccer/ksa.1': { name: 'Saudi Pro League', on: [SPORT_TV] },
  'racing/f1': { name: 'Formula 1', on: [DAZN] },
  'basketball/nba': { name: 'NBA', on: [SPORT_TV] },
  'baseball/mlb': { name: 'MLB', on: [] },
  'tennis/atp': { name: 'ATP', on: [] },
  'tennis/wta': { name: 'WTA', on: [] },
  'football/nfl': { name: 'NFL', on: [DAZN] },
  'hockey/nhl': { name: 'NHL', on: [DAZN, SPORT_TV] },
  'mma/ufc': { name: 'UFC', on: [SPORT_TV] },
};

export const competitionName = (id: string) => BY_COMPETITION[id]?.name ?? id;

/** Who to watch this one with. */
export function broadcastersOf({ competition, teams }: Fixture): Broadcaster[] {
  // Two clubs keep their home games of the league to themselves.
  if (competition === 'soccer/por.1') {
    const home = teams[0]?.name ?? '';
    if (/benfica/i.test(home)) return [BTV];
    if (/moreirense/i.test(home)) return [TVI];
  }
  return BY_COMPETITION[competition]?.on ?? [];
}
