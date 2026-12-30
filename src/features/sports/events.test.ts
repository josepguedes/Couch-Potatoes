import { describe, expect, it } from 'vitest';
import { eventsOf, OPENS_BEFORE_MS } from './events';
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

  it('offers each channel of the broadcaster once, in its best picture, when the guide is silent', () => {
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
    expect(event?.ids).toEqual(['s1', 's2']);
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
});
