import { describe, expect, it } from 'vitest';
import { byDay, monthsAhead, parseFixtures, weeksAhead } from './schedule';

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
  it('keeps this week so far and what is to come within four weeks, home team first', () => {
    const found = parseFixtures(
      {
        leagues: [{ name: 'Liga' }],
        events: [
          event('soon', '2026-12-27T15:00Z'),
          event('played', '2026-12-26T10:00Z', 'post'),
          event('lastweek', '2026-12-18T10:00Z', 'post'),
          event('far', '2027-02-20T15:00Z'),
        ],
      },
      'Football',
      now,
    );
    expect(found.map((f) => [f.name, f.league, f.teams.map((t) => t.name)])).toEqual([
      ['match soon', 'Liga', ['Home', 'Away']],
      ['match played', 'Liga', ['Home', 'Away']],
    ]);
    expect(byDay(found)).toHaveLength(2);
  });

  it('asks for the next month when the days ahead reach into it', () => {
    expect(monthsAhead(now)).toEqual(['202612', '202701']);
  });

  it('draws whole weeks from Monday, today in the first and the last day ahead in them', () => {
    const days = weeksAhead(now);
    expect(days.length % 7).toBe(0);
    expect(new Date(days[0]!).getDay()).toBe(1);
    expect(days.indexOf(new Date(now).setHours(0, 0, 0, 0))).toBeLessThan(7);
    expect(days).toContain(new Date(now + 28 * 86_400_000).setHours(0, 0, 0, 0));
  });
});
