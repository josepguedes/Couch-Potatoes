import { describe, expect, it, vi } from 'vitest';
import { isEmbeddedSubtitleUrl } from '@/features/addons/streamingServer';
import {
  european,
  fetchTranslated,
  originalUrl,
  parseTranslated,
  readAnswer,
  shareOut,
  spokenOnly,
  toUnits,
  translateCues,
  translatedUrl,
  translationsFor,
  wrapLine,
} from './translate';

const cue = (start: number, text: string, end = start + 2) => ({ start, end, text });
/** Marks what went through it, keeping the number of words. */
const upper = vi.fn(async (texts: string[]) => texts.map((t) => t.toUpperCase()));

describe('addresses', () => {
  it('say what a translated file is made from', () => {
    const url = 'https://subs.example/file/1?x=a:b';
    const made = translatedUrl('pt', 'pt-BR', url);
    expect(parseTranslated(made)).toEqual({ to: 'pt', from: 'pt-BR', url });
    expect(originalUrl(made)).toBe(url);
    expect(originalUrl(url)).toBe(url);
    expect(parseTranslated(url)).toBeNull();
  });
  it('of a track inside the video still counts as inside it (it is in sync)', () => {
    const track = 'http://127.0.0.1:1/subtitles/embedded?src=x&index=2';
    expect(isEmbeddedSubtitleUrl(translatedUrl('pt', 'en', track))).toBe(true);
  });
});

describe('what is translated', () => {
  const f = (lang: string, url = lang, forced = false) => ({ lang, url, forced });
  it('only a language with no subtitles, from English first', () => {
    expect(translationsFor([f('fr'), f('en', 'e1'), f('en', 'e2')])).toEqual([
      { to: 'pt', from: 'en', url: 'e1' },
      { to: 'pt', from: 'en', url: 'e2' },
      { to: 'pt', from: 'fr', url: 'fr' },
    ]);
  });
  it('Brazilian subtitles are adapted, before anything else; English is left alone', () => {
    expect(translationsFor([f('en'), f('pt-BR', 'br')])).toEqual([
      { to: 'pt', from: 'pt-BR', url: 'br' },
    ]);
    expect(translationsFor([f('pt'), f('pt-BR'), f('en')])).toEqual([]);
    expect(translationsFor([])).toEqual([]);
  });
  it('from the language spoken in the film, when it is a close one', () => {
    const files = [f('en'), f('es'), f('ja')];
    expect(translationsFor(files, 'es')[0]!.from).toBe('es');
    expect(translationsFor(files, 'ja')[0]!.from).toBe('en');
  });
  it('forced tracks do not count, nor are they translated', () => {
    expect(translationsFor([f('pt', 'signs', true), f('en')])).toEqual([
      { to: 'pt', from: 'en', url: 'en' },
    ]);
  });
});

describe('sentences', () => {
  it('join a sentence that runs over two subtitles, not across a pause', () => {
    const units = toUnits(
      [cue(0, 'I told him that'), cue(2.1, 'it was over.'), cue(5, 'Wait'), cue(20, 'here.')],
      'en',
    );
    expect(units.map((u) => u.text)).toEqual(['I told him that it was over.', 'Wait', 'here.']);
  });
  it('keep two voices apart', () => {
    expect(toUnits([cue(0, '- Yes.\n- No.')], 'en').map((u) => u.text)).toEqual([
      '- Yes.',
      '- No.',
    ]);
  });
  it('keep two voices apart when only the first is marked', () => {
    const units = toUnits([cue(0, '- Give him the kick.\nWhat?')], 'en');
    expect(units.map((u) => u.text)).toEqual(['- Give him the kick.', 'What?']);
  });
  it('are shared out without losing a word', () => {
    const text = 'Eu disse-lhe que tudo tinha acabado, para sempre';
    const pieces = shareOut(text, [15, 12]);
    expect(pieces).toHaveLength(2);
    expect(pieces.join(' ')).toBe(text);
    expect(shareOut('a b c', [1, 1, 90])).toEqual(['a', 'b', 'c']);
    expect(shareOut('Acabou', [10, 10])).toEqual(['Acabou', 'Acabou']);
  });
  it('are put on two lines when long', () => {
    const long = 'Nunca me disse onde estava escondido o dinheiro todo';
    expect(wrapLine(long).split('\n')).toHaveLength(2);
    expect(wrapLine('Curta')).toBe('Curta');
  });
});

describe('wording', () => {
  it('leaves out sounds and who speaks, and writes shouting as a sentence', () => {
    const cues = [
      '[GUN COCKS]',
      'JOHN: You okay?',
      '- [sighs] No.\n- GET OUT OF HERE!',
      'FBI!',
      '♪ La ♪',
    ];
    expect(spokenOnly(cues.map((x, i) => cue(i, x))).map((c) => c.text)).toEqual([
      'You okay?',
      '- No.\n- Get out of here!',
      'FBI!',
      '♪ La ♪',
    ]);
  });
  it('swaps the Brazilian words that are left, article included', () => {
    expect(european('Vamos tomar café da manhã no banheiro, mamãe.')).toBe(
      'Vamos tomar pequeno-almoço na casa de banho, mamã.',
    );
    expect(european('Celular? O extremo da celularidade.')).toBe(
      'Telemóvel? O extremo da celularidade.',
    );
  });
});

describe('translating', () => {
  it('keeps the times and the number of subtitles', async () => {
    const cues = [
      cue(0, 'I told him that'),
      cue(2.1, 'it was over.'),
      cue(5, '♪'),
      cue(9, '- A\n- B'),
    ];
    const out = await translateCues(cues, 'en', 'pt', undefined, upper);
    expect(out.map((c) => [c.start, c.end])).toEqual(cues.map((c) => [c.start, c.end]));
    expect(out.map((c) => c.text)).toEqual(['I TOLD HIM THAT', 'IT WAS OVER.', '♪', '- A\n- B']);
  });
  it('asks in several requests, and never twice for the same line', async () => {
    const cues = Array.from({ length: 250 }, (_, i) => cue(i * 5, `Line number ${i}.`));
    upper.mockClear();
    await translateCues(cues, 'fr', 'pt', undefined, upper);
    expect(upper).toHaveBeenCalledTimes(3);
    await translateCues([...cues, cue(2000, 'New.')], 'fr', 'pt', undefined, upper);
    expect(upper).toHaveBeenCalledTimes(4);
    expect(upper.mock.lastCall![0]).toEqual(['New.']);
  });
  it('reads both shapes of answer and refuses one with lines missing', () => {
    expect(readAnswer(['a', 'b'], 2)).toEqual(['a', 'b']);
    expect(readAnswer([['a', 'en']], 1)).toEqual(['a']);
    expect(() => readAnswer(['a'], 2)).toThrow();
    expect(() => readAnswer({}, 1)).toThrow();
  });
  it('a track still being read stays unfinished', async () => {
    const file = await fetchTranslated(translatedUrl('pt', 'en', 'x'), async () => ({
      cues: [cue(0, '♪')],
      complete: false,
    }));
    expect(file.complete).toBe(false);
  });
});
