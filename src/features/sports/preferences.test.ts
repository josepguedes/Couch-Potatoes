import { describe, expect, it } from 'vitest';
import { isFavourite, isPicked, readPrefs, toggledGame, toggledTeam } from './preferences';

describe('what a viewer follows', () => {
  it('reads what was saved and ignores what is not text', () => {
    expect(readPrefs({ sports: ['Football', 3], teams: ['Football:Porto'] })).toEqual({
      sports: ['Football'],
      off: [],
      teams: ['Football:Porto'],
      games: [],
    });
  });

  it('has no choice made before the first one', () => {
    expect(readPrefs(undefined).sports).toBeNull();
  });
});

describe('picked matches', () => {
  it('adds and takes out a match, and lets go of the old ones', () => {
    const day = 86_400_000;
    const old = toggledGame([], { id: 'Football:1', start: day }, day);
    const both = toggledGame(old, { id: 'Football:2', start: 9 * day }, 8 * day);
    expect(both).toEqual([`Football:2@${9 * day}`]);
    expect(isPicked(both, 'Football:2')).toBe(true);
    // Put off to another day, it is still the same match.
    expect(toggledGame(both, { id: 'Football:2', start: 10 * day }, 8 * day)).toEqual([]);
  });
});

describe('favourite teams', () => {
  it('knows a team under another spelling, in its own sport only', () => {
    const teams = toggledTeam([], 'Football', 'Man City');
    expect(isFavourite(teams, 'Football', 'Manchester City')).toBe(true);
    expect(isFavourite(teams, 'Basketball', 'Man City')).toBe(false);
    expect(toggledTeam(teams, 'Football', 'Manchester City')).toEqual([]);
  });
});
