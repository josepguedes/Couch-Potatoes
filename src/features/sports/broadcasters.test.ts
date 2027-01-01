import { describe, expect, it } from 'vitest';
import { broadcastersOf, competitionName } from './broadcasters';
import { COMPETITIONS, type Fixture } from './schedule';

const match = (competition: string, home: string): Fixture => ({
  id: '1',
  sport: 'Football',
  competition,
  league: '',
  name: '',
  teams: [
    { name: home, logo: null },
    { name: 'Away', logo: null },
  ],
  start: 0,
});
const names = (f: Fixture) => broadcastersOf(f).map((b) => b.name);

describe('where to watch', () => {
  it('knows every competition of the calendar', () => {
    for (const id of Object.values(COMPETITIONS).flat()) expect(competitionName(id)).not.toBe(id);
  });

  it('follows the home club in the Portuguese league only', () => {
    expect(names(match('soccer/por.1', 'Porto'))).toEqual(['Sport TV']);
    expect(names(match('soccer/por.1', 'Benfica'))).toEqual(['Benfica TV']);
    expect(names(match('soccer/uefa.champions', 'Benfica'))).toEqual(['Sport TV', 'DAZN']);
  });
});
