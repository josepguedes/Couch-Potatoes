import { describe, expect, it } from 'vitest';
import { peopleOnline, pictureName } from './online';

const film = { kind: 'movie', id: 5, title: 'Dune', since: 20, picture: '/abc.jpg' };

describe('peopleOnline', () => {
  it('knows a television, and a film sent to one', () => {
    const people = peopleOnline({
      ana: [
        { place: 'tv', since: 2 },
        { place: 'phone', since: 1, watching: { ...film, onTv: true } },
      ],
    });
    expect(people.ana).toMatchObject([
      { place: 'phone', watching: { onTv: true } },
      { place: 'tv', watching: null },
    ]);
  });

  it('shows someone in two places where they are watching', () => {
    const people = peopleOnline({
      ana: [
        { place: 'app', since: 1, watching: film },
        { place: 'web', since: 9, watching: null },
      ],
      rui: [{ place: 'phone', since: 3 }],
    });
    expect(people.ana).toMatchObject([
      { place: 'app', watching: { title: 'Dune' } },
      { place: 'web', watching: null },
    ]);
    expect(people.rui).toEqual([{ place: 'phone', since: 3, watching: null }]);
  });

  it('drops what does not have the right shape', () => {
    const people = peopleOnline({
      a: [{ place: 'moon' }],
      b: [{ place: 'app', since: 'x', watching: { kind: 'movie', id: 1 } }],
      c: [{ place: 'app', since: 1, watching: { ...film, picture: 'https://bad.test/x' } }],
    });
    expect(people.a).toBeUndefined();
    expect(people.b).toEqual([{ place: 'app', since: 0, watching: null }]);
    expect(people.c![0]!.watching!.picture).toBeUndefined();
  });
});

it('takes the name of a picture out of its address', () => {
  expect(pictureName('https://image.tmdb.org/t/p/w1280/aB-1.jpg')).toBe('/aB-1.jpg');
  expect(pictureName(null)).toBeUndefined();
});
