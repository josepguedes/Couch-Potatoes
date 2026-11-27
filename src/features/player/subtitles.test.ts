import { describe, expect, it } from 'vitest';
import {
  cueAt,
  decodeSubtitleBytes,
  languageRank,
  normalizeLang,
  parseSubtitles,
} from './subtitles';

const SRT = `1
00:00:01,000 --> 00:00:03,500
<i>Olá,</i> mundo!

2
00:00:04,000 --> 00:00:06,000
{\\an8}Segunda
linha

3
bad timing
ignored
`;

const VTT = `WEBVTT

00:01.000 --> 00:02.000
Hello

intro
01:00:00.500 --> 01:00:01.000 align:start
<v Bob>Late</v>
`;

describe('parseSubtitles', () => {
  it('reads SRT, strips tags, keeps line breaks', () => {
    expect(parseSubtitles(SRT)).toEqual([
      { start: 1, end: 3.5, text: 'Olá, mundo!' },
      { start: 4, end: 6, text: 'Segunda\nlinha' },
    ]);
  });

  it('reads WebVTT with short and long timestamps', () => {
    expect(parseSubtitles(VTT)).toEqual([
      { start: 1, end: 2, text: 'Hello' },
      { start: 3600.5, end: 3601, text: 'Late' },
    ]);
  });

  it('finds the cue at a time', () => {
    const cues = parseSubtitles(SRT);
    expect(cueAt(cues, 2)?.text).toBe('Olá, mundo!');
    expect(cueAt(cues, 3.7)).toBeNull();
    expect(cueAt(cues, 5)?.text).toBe('Segunda\nlinha');
    expect(cueAt([], 1)).toBeNull();
  });
});

describe('encoding and languages', () => {
  it('falls back to Windows-1252 for Portuguese accents', () => {
    const latin1 = new Uint8Array([0x4e, 0xe3, 0x6f]); // "Não" in cp1252
    expect(decodeSubtitleBytes(latin1.buffer)).toBe('Não');
    expect(decodeSubtitleBytes(new TextEncoder().encode('Não').buffer as ArrayBuffer)).toBe('Não');
  });

  it('normalises and ranks languages', () => {
    expect(normalizeLang('por')).toBe('pt');
    expect(normalizeLang('pob')).toBe('pt-BR');
    expect(languageRank('por', 'pt')).toBeLessThan(languageRank('pob', 'pt'));
    expect(languageRank('eng', 'en')).toBe(0);
  });
});

describe('parseSubtitles (ASS)', () => {
  it('reads Dialogue lines, drops override codes and keeps line breaks', () => {
    const ass = `[Script Info]
Title: x

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:01.50,0:00:03.00,Default,,0,0,0,,{\\i1}Olá,{\\i0} mundo\\NSegunda linha
Dialogue: 0,0:00:05.00,0:00:04.00,Default,,0,0,0,,bad timing`;
    expect(parseSubtitles(ass)).toEqual([
      { start: 1.5, end: 3, text: 'Olá, mundo\nSegunda linha' },
    ]);
  });
});
