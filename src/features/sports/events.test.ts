import { describe, expect, it } from 'vitest';
import {
  eventsOf,
  OPENS_BEFORE_MS,
  PLAYS_BEFORE_MS,
  sportTvEvents,
  withoutOver,
  withoutPlaced,
} from './events';
import type { Fixture } from './schedule';
import type { SportsItem } from './sports';

const start = Date.parse('2026-12-30T20:00Z');
const fixture: Fixture = {
  id: 'Football:1',
  sport: 'Football',
  competition: 'soccer/por.1',
  league: 'Liga Portugal',
  name: 'Porto at Sporting CP',
  teams: [
    { name: 'Sporting CP', logo: 'a.png' },
    { name: 'Porto', logo: 'b.png' },
  ],
  start,
};
const channel = (id: string, name: string, title?: string): SportsItem => ({
  id,
  name,
  poster: null,
  when: null,
  genres: ['Football'],
  channel: true,
  programmes: title ? [{ title, start: start - 600_000, end: start + 7_200_000 }] : [],
});

describe('live events from the calendar', () => {
  it('opens half an hour before the start, and not before', () => {
    const channels = [channel('c1', 'SPORT TV 1 FHD')];
    expect(eventsOf([fixture], channels, start - OPENS_BEFORE_MS - 60_000)).toEqual([]);
    const [event] = eventsOf([fixture], channels, start - OPENS_BEFORE_MS);
    expect(event).toMatchObject({
      id: 'event:Football:1',
      name: 'Sporting CP vs Porto',
      logos: ['a.png', 'b.png'],
      ids: ['c1'],
    });
  });

  it('closes when the match is over', () => {
    expect(eventsOf([fixture], [channel('c1', 'SPORT TV 1')], start + 4 * 3_600_000)).toEqual([]);
  });

  it('prefers the channels whose guide names the game', () => {
    const [event] = eventsOf(
      [fixture],
      [
        channel('c1', 'SPORT TV 1'),
        channel('c2', 'Canal 11', 'Liga: Sporting v FC Porto'),
        channel('c3', 'Eleven 1', 'Liga: Braga v Boavista'),
      ],
      start,
    );
    expect(event?.ids).toEqual(['c2']);
  });

  it('is not made without a channel, nor when the addon lists the match already', () => {
    expect(eventsOf([fixture], [channel('c1', 'Eleven 1')], start)).toEqual([]);
    const listed: SportsItem = {
      id: 'm',
      name: 'Sporting vs FC Porto',
      poster: null,
      when: null,
      genres: ['Football'],
    };
    expect(eventsOf([fixture], [listed, channel('c1', 'SPORT TV 1')], start)).toEqual([]);
  });

  it('offers every version of each channel of the broadcaster, best name first, when the guide is silent', () => {
    const [event] = eventsOf(
      [fixture],
      [
        channel('s2', 'SPORT TV 2 HD'),
        channel('s1sd', 'SPORT TV 1 SD'),
        channel('s1', 'SPORT TV 1 FHD'),
        channel('d', 'DAZN 1'),
      ],
      start,
    );
    expect(event?.ids).toEqual(['s1', 's1sd', 's2']);
  });

  it('puts the match on the channel the guide of Sport TV names, and on no other', () => {
    const all = [
      channel('s1', 'SPORT TV 1 FHD'),
      channel('s2', 'SPORT TV 2 HD'),
      channel('s3', 'SPORT.TV3'),
      channel('plus', 'Sport TV + HD'),
    ];
    const guide = [
      {
        channel: '3',
        title: 'SPORTING CP X FC PORTO',
        start: start - 600_000,
        end: start + 7_200_000,
      },
      { channel: '1', title: 'BRAGA X BOAVISTA', start, end: start + 7_200_000 },
      { channel: '6', title: 'ANTEVISÃO SPORTING CP X FC PORTO', start, end: start + 900_000 },
    ];
    expect(eventsOf([fixture], all, start, true, { sportTv: guide })[0]?.ids).toEqual(['s3']);
  });

  it('is not made when Sport TV, the only holder of the rights, does not list the game', () => {
    const all = [channel('s1', 'SPORT TV 1'), channel('s2', 'SPORT TV 2')];
    expect(eventsOf([fixture], all, start, true, { sportTv: [] })).toEqual([]);
    // Guide not known yet: the channels of the broadcaster are offered.
    expect(eventsOf([fixture], all, start)[0]?.ids).toEqual(['s1', 's2']);
  });

  it('uses the channels of DAZN for a match its schedule lists, and none when it does not', () => {
    const premier: Fixture = {
      ...fixture,
      id: 'Football:2',
      competition: 'soccer/eng.1',
      teams: [
        { name: 'Fulham', logo: null },
        { name: 'Arsenal', logo: null },
      ],
    };
    const all = [channel('d1', 'DAZN 1'), channel('d2', 'DAZN 2'), channel('s1', 'SPORT TV 1')];
    const on = [
      {
        id: 'x',
        title: 'Fulham x Arsenal',
        competition: 'Premier League',
        sport: 'Futebol',
        teams: ['Fulham', 'Arsenal'],
        start,
        end: start + 7_200_000,
        image: 'https://img/premier.png',
        free: false,
        logos: ['f.png', 'a.png'],
      },
    ];
    const [event] = eventsOf([premier], all, start, true, { dazn: on });
    expect(event?.ids).toEqual(['d1', 'd2']);
    expect(event?.poster).toBe('https://img/premier.png');
    // No crests in the calendar's fixture: DAZN's, each with its own team.
    expect(event?.logos).toEqual(['f.png', 'a.png']);
    expect(eventsOf([premier], all, start, true, { dazn: [] })).toEqual([]);
  });

  it('makes a match of DAZN that the calendar does not have', () => {
    const basket: Fixture = { ...fixture, id: 'dazn:b', sport: 'Basketball', competition: 'dazn' };
    const on = [
      {
        id: 'b',
        title: 'Sporting CP x SL Benfica',
        competition: 'Liga Betclic',
        sport: 'Basquetebol',
        teams: ['Sporting CP', 'Porto'],
        start,
        end: start + 7_200_000,
        image: null,
        free: false,
        logos: [],
      },
    ];
    expect(
      eventsOf([basket], [channel('d1', 'DAZN 1')], start, true, { dazn: on })[0]?.ids,
    ).toEqual(['d1']);
  });

  it('puts a free match of DAZN on FIFA+, never on the channels of DAZN', () => {
    const congo: Fixture = {
      ...fixture,
      id: 'dazn:c',
      competition: 'dazn',
      teams: [
        { name: 'CARA', logo: null },
        { name: 'AS Otohô', logo: null },
      ],
    };
    const on = [
      {
        id: 'c',
        title: 'CARA vs. AS Otohô',
        competition: 'Ligue 1',
        sport: 'Futebol',
        teams: ['CARA', 'AS Otohô'],
        start,
        end: start + 7_200_000,
        image: null,
        free: true,
        logos: [],
      },
    ];
    const dazn = [channel('d1', 'DAZN 1')];
    expect(eventsOf([congo], dazn, start, true, { dazn: on })).toEqual([]);
    const both = [...dazn, channel('f', 'FIFA+ (em português)')];
    expect(eventsOf([congo], both, start, true, { dazn: on })[0]?.ids).toEqual(['f']);
  });

  it('places a game on Sport TV by its guide even where no rights are known for the league', () => {
    const saudi: Fixture = {
      ...fixture,
      id: 'Football:9',
      competition: 'soccer/ksa.1',
      league: 'Saudi Pro League',
      name: 'Al Hilal at Al Nassr',
      teams: [
        { name: 'Al Nassr', logo: null },
        { name: 'Al Hilal', logo: null },
      ],
    };
    const all = [channel('s1', 'SPORT TV 1 FHD'), channel('s2', 'SPORT TV 2 HD')];
    const guide = [{ channel: '1', title: 'AL NASSR X AL HILAL', start, end: start + 7_200_000 }];
    expect(eventsOf([saudi], all, start, true, { sportTv: guide })[0]?.ids).toEqual(['s1']);
  });

  it('puts the guide’s channel in place of the addon’s own listing of the same game', () => {
    const listed: SportsItem = {
      id: 'm',
      name: 'Sporting vs FC Porto',
      poster: null,
      when: null,
      genres: ['Football'],
    };
    const all = [listed, channel('s3', 'SPORT.TV3')];
    const guide = [
      { channel: '3', title: 'SPORTING CP X FC PORTO', start, end: start + 7_200_000 },
    ];
    const events = eventsOf([fixture], all, start, true, { sportTv: guide });
    expect(events[0]?.ids).toEqual(['s3']);
    // The addon's card of the game goes, so the game is there once; its channels stay.
    expect(withoutPlaced(all, events)).toEqual([all[1]]);
    expect(withoutPlaced(all, [])).toEqual(all);
  });
});

describe('the versions of a channel', () => {
  it('offers the backups too, after the channel own feeds', () => {
    const [event] = eventsOf(
      [fixture],
      [channel('s1b', 'SPORT TV 1 (BACKUP)'), channel('s1', 'SPORT TV 1 HD')],
      start,
    );
    expect(event?.ids).toEqual(['s1', 's1b']);
  });
});

describe('when a live event can be played and when it is over', () => {
  const channels = [channel('c1', 'SPORT TV 1 FHD')];
  it('is listed half an hour before but plays only five minutes before', () => {
    const [event] = eventsOf([fixture], channels, start - OPENS_BEFORE_MS);
    expect(event?.opensAt).toBe(start - PLAYS_BEFORE_MS);
  });
  it('is gone as soon as the schedule says the game is over, on time or not', () => {
    const over: Fixture = { ...fixture, state: 'post' };
    expect(eventsOf([over], channels, start + 3_600_000)).toEqual([]);
    // Still being played after the time it should have ended: kept while the schedule says so.
    const long: Fixture = { ...fixture, state: 'in' };
    expect(eventsOf([long], channels, start + 3 * 3_600_000)).toHaveLength(1);
    expect(eventsOf([fixture], channels, start + 3 * 3_600_000)).toEqual([]);
  });
});

describe('games from the guide of Sport TV', () => {
  const channels = [channel('s1', 'SPORT TV 1 FHD'), channel('s2', 'SPORT TV 2 HD')];
  const entry = (channel: string, title: string, from: number, to: number) => ({
    channel,
    title,
    start: from,
    end: to,
    sport: 'FUTEBOL',
  });
  const followed = ['Football'];
  it('makes a live of a game of any sport on the Portuguese channel of the guide', () => {
    const guide = [entry('1', 'NASHVILLE PREDATORS X FLORIDA PANTHERS', start, start + 9_000_000)];
    const [event] = sportTvEvents(guide, channels, [], start - 60_000, true, followed);
    expect(event).toMatchObject({
      name: 'Nashville Predators vs Florida Panthers',
      ids: ['s1'],
      opensAt: start - PLAYS_BEFORE_MS,
    });
  });
  it('waits for half an hour before, drops what is over, and skips shows and repeats', () => {
    const game = entry('1', 'A X B', start, start + 3_600_000);
    expect(
      sportTvEvents([game], channels, [], start - OPENS_BEFORE_MS - 60_000, true, followed),
    ).toEqual([]);
    expect(sportTvEvents([game], channels, [], start + 3_600_000, true, followed)).toEqual([]);
    const show = entry('1', 'RESUMO: A X B', start, start + 3_600_000);
    expect(sportTvEvents([show], channels, [], start, true, followed)).toEqual([]);
    const made = eventsOf([fixture], [channel('c1', 'SPORT TV 1 FHD')], start);
    const same = entry('1', 'SPORTING CP X PORTO', start, start + 9_000_000);
    expect(sportTvEvents([same], channels, made, start, true, followed)).toEqual([]);
  });
});

describe('games the addon lists that are over', () => {
  it('leaves out a game the schedule says is over, and keeps the rest', () => {
    const list = (name: string): SportsItem => ({
      id: name,
      name,
      poster: null,
      when: null,
      genres: ['Football'],
    });
    const over: Fixture = { ...fixture, state: 'post' };
    const listed = [list('Sporting CP vs Porto'), list('Benfica vs Braga')];
    expect(withoutOver(listed, [over], start + 3_600_000).map((m) => m.name)).toEqual([
      'Benfica vs Braga',
    ]);
  });
});

describe('the sport of a game from the guide of Sport TV', () => {
  const channels = [channel('s1', 'SPORT TV 1 FHD')];
  const hockey = {
    channel: '1',
    title: 'NASHVILLE PREDATORS X FLORIDA PANTHERS',
    start,
    end: start + 9_000_000,
    sport: 'HOQUEI NO GELO',
    league: 'NHL - HOQUEI NO GELO',
    image: 'https://x/y.png',
  };
  it('makes the game only of a sport that is followed, with the picture of the guide', () => {
    expect(sportTvEvents([hockey], channels, [], start, true, ['Football'])).toEqual([]);
    const [event] = sportTvEvents([hockey], channels, [], start, true, ['Football', 'Hockey']);
    expect(event).toMatchObject({
      poster: 'https://x/y.png',
      genres: ['Hockey', 'NHL - HOQUEI NO GELO'],
    });
  });
});
