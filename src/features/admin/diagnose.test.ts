import { describe, expect, it } from 'vitest';
import { explainStreams, explainSubs, wantedLangs, type LangTest } from './diagnose';

const rep = (total: number, error: string | null = null) => ({ total, error });
const test = (lang: string, listed: number, usable: number): LangTest => ({
  lang,
  listed,
  tested: Math.min(listed, 3),
  usable,
  error: null,
});

describe('explainStreams', () => {
  const base = { imdb: 'tt1', supporting: 1, reports: [rep(5)], playable: 2 };

  it('names the first thing that is wrong', () => {
    expect(explainStreams({ ...base, imdb: null })).toBe('no_imdb');
    expect(explainStreams({ ...base, supporting: 0, reports: [] })).toBe('no_addons');
    expect(explainStreams({ ...base, reports: [rep(0, 'timeout'), rep(0, '500')] })).toBe(
      'all_failed',
    );
    expect(explainStreams({ ...base, reports: [rep(0), rep(0)], playable: 0 })).toBe('none_found');
    expect(explainStreams({ ...base, playable: 0 })).toBe('none_playable');
    expect(explainStreams(base)).toBe('ok');
  });

  it('is not "all failed" when one addon answered, even with nothing', () => {
    expect(explainStreams({ ...base, reports: [rep(0, 'x'), rep(0)], playable: 0 })).toBe(
      'none_found',
    );
  });
});

describe('explainSubs', () => {
  it('tells apart no subtitles, no subtitles in the language, none that work, and fine', () => {
    expect(explainSubs({ total: 0, tests: [test('pt', 0, 0)] })).toBe('subs_none');
    expect(explainSubs({ total: 90, tests: [test('pt', 0, 0), test('en', 0, 0)] })).toBe(
      'subs_lang_missing',
    );
    expect(explainSubs({ total: 90, tests: [test('pt', 3, 0), test('en', 3, 0)] })).toBe(
      'subs_unusable',
    );
    expect(explainSubs({ total: 90, tests: [test('pt', 0, 0), test('en', 4, 2)] })).toBe('subs_ok');
  });
});

describe('wantedLangs', () => {
  it('checks Portuguese, Brazilian Portuguese and English for a Portuguese viewer', () => {
    expect(wantedLangs('pt')).toEqual(['pt', 'pt-BR', 'en']);
    expect(wantedLangs('en')).toEqual(['en']);
  });
});
