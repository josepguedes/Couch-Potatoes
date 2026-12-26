import { describe, expect, it } from 'vitest';
import { byDay, monthsAhead, parseFixtures } from './schedule';

const now = Date.parse('2026-12-26T12:00Z');
const event = (id: string, date: string, state = 'pre') => ({
  id,
  name: `match ${id}`,
  date,
  status: { type: { state } },
  competitions: [
    {
      competitors: [
        { homeAway: 'away', team: { shortDisplayName: 'Away' } },
        { homeAway: 'home', team: { shortDisplayName: 'Home' } },
      ],
    },
  ],
});

describe('the coming days', () => {
  it('keeps what is still to start within a week, home team first', () => {
    const found = parseFixtures(
      {
        leagues: [{ name: 'Liga' }],
        events: [
          event('soon', '2026-12-27T15:00Z'),
          event('played', '2026-12-26T10:00Z', 'post'),
          event('far', '2027-01-20T15:00Z'),
        ],
      },
      'Football',
      now,
    );
    expect(found.map((f) => [f.name, f.league, f.teams.map((t) => t.name)])).toEqual([
      ['match soon', 'Liga', ['Home', 'Away']],
    ]);
    expect(byDay(found)).toHaveLength(1);
  });

  it('asks for the next month when the week reaches into it', () => {
    expect(monthsAhead(now)).toEqual(['202612', '202701']);
  });
});
