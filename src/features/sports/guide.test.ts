import { describe, expect, it } from 'vitest';
import { gameOf, withGuide, type Guided } from './guide';

const channel = (id: string, title: string): Guided => ({
  id,
  name: id,
  poster: null,
  when: null,
  genres: ['Football'],
  channel: true,
  programmes: [{ title, start: 0, end: 100 }],
});

describe('matches from the TV guide', () => {
  it('reads the teams and the competition', () => {
    expect(gameOf('Live PL: Everton v Manchester City')).toEqual({
      league: 'PL',
      teams: ['Everton', 'Manchester City'],
    });
    expect(gameOf('Scottish Premiership Round Up Show')).toBeNull();
  });

  it('adds channels to a match already listed, and lists the live ones it was missing', () => {
    const listed = {
      id: 'm1',
      name: 'Everton vs Manchester City FC',
      poster: null,
      when: null,
      genres: ['Football'],
    };
    const out = withGuide(
      [listed],
      [
        channel('a', 'PL: Everton v Man City'),
        channel('b', 'Live EFL: Southampton v West Ham'),
        channel('c', 'EFL: Southampton - West Ham'),
        channel('d', 'PL: Spurs v Brighton Highlights'),
        channel('e', 'PL: United v Sunderland 96/97'),
      ],
      50,
    );
    expect(out.map((m) => [m.name, m.ids])).toEqual([
      ['Everton vs Manchester City FC', ['m1', 'a']],
      ['Southampton vs West Ham', ['b', 'c']],
    ]);
  });
});
