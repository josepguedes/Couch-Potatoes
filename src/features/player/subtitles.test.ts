import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  cueAt,
  embeddedTrackLang,
  alignTiming,
  cueTime,
  decodeSubtitleBytes,
  politeFetch,
  repairMojibake,
  fitsDuration,
  guessTimingFromDuration,
  languageRank,
  normalizeLang,
  parseSubtitles,
  pickWorkingSubtitle,
  type SubtitleFile,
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

  it('reads the many ways addons write Portuguese and English', () => {
    for (const x of ['por', 'pt', 'Portuguese', 'Português', 'portugues (portugal)'])
      expect(normalizeLang(x)).toBe('pt');
    for (const x of ['pob', 'pt-BR', 'pt_br', 'ptbr', 'Português (Brasil)', 'Brazilian'])
      expect(normalizeLang(x)).toBe('pt-BR');
    for (const x of ['eng', 'en-US', 'English', 'Inglês', 'English (UK)'])
      expect(normalizeLang(x)).toBe('en');
  });

  it('normalises and ranks languages', () => {
    expect(normalizeLang('por')).toBe('pt');
    expect(normalizeLang('pob')).toBe('pt-BR');
    expect(languageRank('por', 'pt')).toBeLessThan(languageRank('pob', 'pt'));
    expect(languageRank('eng', 'en')).toBe(0);
    // Portuguese and English always come before the other languages.
    expect(languageRank('eng', 'pt')).toBeLessThan(languageRank('spa', 'pt'));
    expect(languageRank('por', 'en')).toBeLessThan(languageRank('spa', 'en'));
    expect(languageRank('eng', 'en')).toBeLessThan(languageRank('por', 'en'));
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

describe('fitsDuration', () => {
  const cues = (lastEnd: number) => [
    { start: 1, end: 2, text: 'a' },
    { start: lastEnd - 1, end: lastEnd, text: 'b' },
  ];
  it('accepts files that end near the video end', () => {
    expect(fitsDuration(cues(5900), 6000)).toBe(true);
  });
  it('rejects files for a longer cut or that stop early', () => {
    expect(fitsDuration(cues(7000), 6000)).toBe(false);
    expect(fitsDuration(cues(1000), 6000)).toBe(false);
  });
  it('accepts anything while the duration is unknown', () => {
    expect(fitsDuration(cues(7000), 0)).toBe(true);
  });
});

describe('pickWorkingSubtitle', () => {
  const file = (lastEnd: number, complete = true): SubtitleFile => ({
    cues: lastEnd ? [{ start: lastEnd - 1, end: lastEnd, text: 'x' }] : [],
    complete,
  });
  const loader = (files: Record<string, SubtitleFile | Error>) => async (url: string) => {
    const f = files[url];
    if (!f || f instanceof Error) throw f ?? new Error('404');
    return f;
  };

  it('skips broken files and returns the first that fits', async () => {
    const pick = await pickWorkingSubtitle(
      ['a', 'b', 'c', 'd'],
      loader({ a: new Error('x'), b: file(9000), c: file(5950), d: file(5950) }),
      6000,
      undefined,
      2,
    );
    expect(pick.url).toBe('c');
  });

  it('falls back to a working file that does not fit', async () => {
    const pick = await pickWorkingSubtitle(
      ['a', 'b'],
      loader({ a: file(9000), b: new Error() }),
      6000,
    );
    expect(pick.url).toBe('a');
  });

  it('accepts an embedded track still being extracted', async () => {
    const pick = await pickWorkingSubtitle(
      ['a', 'b'],
      loader({ a: file(0, false), b: new Error() }),
      6000,
    );
    expect(pick.url).toBe('a');
  });

  it('prefers a complete file over an embedded track still being extracted', async () => {
    const pick = await pickWorkingSubtitle(
      ['inFile', 'b'],
      loader({ inFile: file(300, false), b: file(5950) }),
      6000,
    );
    expect(pick.url).toBe('b');
  });

  it('uses the partial embedded track when it is all there is', async () => {
    const pick = await pickWorkingSubtitle(
      ['inFile', 'b'],
      loader({ inFile: file(300, false) }),
      6000,
    );
    expect(pick.url).toBe('inFile');
  });

  it('fails when nothing works', async () => {
    await expect(pickWorkingSubtitle(['a'], loader({}), 6000)).rejects.toThrow();
  });
});

describe('subtitle timing', () => {
  // A dialogue-like track: irregular gaps, ~2 h.
  const ref = Array.from({ length: 900 }, (_, i) => {
    const start = i * 7.3 + ((i * 37) % 11) * 0.4 + 5;
    return { start, end: start + 2, text: String(i) };
  });
  const transform = (scale: number, offset: number) =>
    ref.map((c) => ({ ...c, start: (c.start - offset) / scale, end: (c.end - offset) / scale }));

  it('leaves an in-sync file alone', () => {
    expect(alignTiming(ref, ref)).toEqual({ scale: 1, offset: 0 });
  });

  it('finds a plain offset', () => {
    const t = alignTiming(ref, transform(1, 2.5))!;
    expect(t.scale).toBe(1);
    expect(t.offset).toBeCloseTo(2.5, 1);
  });

  it('finds a frame-rate drift (file made for 23.976 on a 25 fps video)', () => {
    const scale = 24000 / 1001 / 25;
    const t = alignTiming(ref, transform(scale, 1))!;
    expect(t.scale).toBeCloseTo(scale, 5);
    expect(t.offset).toBeCloseTo(1, 1);
    // Late in the film the corrected cue lands on the reference.
    const shifted = transform(scale, 1);
    expect(cueTime(ref[800]!.start, t)).toBeCloseTo(shifted[800]!.start, 1);
  });

  it('works with a partial reference (track still being extracted)', () => {
    const scale = 25 / (24000 / 1001);
    const t = alignTiming(ref.slice(0, 120), transform(scale, 0))!;
    expect(t.scale).toBeCloseTo(scale, 5);
  });

  it('gives up when the files have nothing in common', () => {
    const other = Array.from({ length: 300 }, (_, i) => ({
      start: i * 13.7 + 3.1,
      end: i * 13.7 + 5,
      text: '',
    }));
    expect(alignTiming(ref, other)?.scale ?? 1).toBe(1);
  });

  it('guesses film → PAL from a file that runs past the end', () => {
    const film = ref.map((c) => ({ ...c }));
    const last = film[film.length - 1]!.end; // ~6570 s
    expect(guessTimingFromDuration(film, last * (24000 / 1001 / 25) + 20)?.scale).toBeCloseTo(
      24000 / 1001 / 25,
      5,
    );
    expect(guessTimingFromDuration(film, last + 200)).toBeNull();
  });
});

describe('embeddedTrackLang', () => {
  const eu = { lang: 'por', title: 'Português europeu' };
  const plain = { lang: 'por', title: 'Português' };
  const both = [plain, eu];
  it('tells European and Brazilian Portuguese apart by title', () => {
    expect(embeddedTrackLang(eu, both)).toBe('pt');
    expect(embeddedTrackLang(plain, both)).toBe('pt-BR');
    expect(embeddedTrackLang({ lang: 'por', title: 'Português (Brasil)' }, [])).toBe('pt-BR');
  });
  it('leaves a lone or other-language track alone', () => {
    expect(embeddedTrackLang(plain, [plain])).toBe('por');
    expect(embeddedTrackLang({ lang: 'eng', title: 'English' }, both)).toBe('eng');
  });
});

describe('parseSubtitles robustness', () => {
  it('keeps cues that are not separated by blank lines', () => {
    const cues = parseSubtitles(
      '1\n00:00:01,000 --> 00:00:02,000\nA\n2\n00:00:03,000 --> 00:00:04,000\nB\n',
    );
    expect(cues.map((c) => c.text)).toEqual(['A', 'B']);
  });

  it('keeps text after a stray blank line inside a cue', () => {
    const cues = parseSubtitles(
      '1\n00:00:01,000 --> 00:00:02,000\nLine one\n\nLine two\n\n2\n00:00:03,000 --> 00:00:04,000\nB\n',
    );
    expect(cues[0]!.text).toBe('Line one\nLine two');
    expect(cues).toHaveLength(2);
  });

  it('decodes HTML entities', () => {
    const [c] = parseSubtitles(
      '1\n00:00:01,000 --> 00:00:02,000\nTom &amp; Jerry &#39;hi&#39;&nbsp;now\n',
    );
    expect(c!.text).toBe("Tom & Jerry 'hi' now");
  });

  it('reads UTF-16 files', () => {
    const text = '1\n00:00:01,000 --> 00:00:02,000\nOlá\n';
    const buf = new Uint16Array([0xfeff, ...[...text].map((ch) => ch.charCodeAt(0))]).buffer;
    expect(parseSubtitles(decodeSubtitleBytes(buf))[0]!.text).toBe('Olá');
  });
});

describe('pickWorkingSubtitle speed', () => {
  it('does not wait for a slow file ranked below one that already works', async () => {
    const never = new Promise<never>(() => undefined);
    const load = (u: string) =>
      u === 'slow'
        ? never
        : Promise.resolve({ cues: [{ start: 1, end: 5950, text: 'x' }], complete: true });
    const pick = await pickWorkingSubtitle(['fast', 'slow'], load, 6000);
    expect(pick.url).toBe('fast');
  });
});

describe('repairMojibake', () => {
  it('undoes text saved as UTF-8 twice', () => {
    expect(repairMojibake('Suas Ãºltimas palavras,\nantes de sua execuÃ§Ã£o, olÃ¡ vocÃª')).toBe(
      'Suas últimas palavras,\nantes de sua execução, olá você',
    );
  });

  it('leaves good text and a real capital Ã alone', () => {
    expect(repairMojibake('NÃO, execução, olá. AÇÃO!')).toBe('NÃO, execução, olá. AÇÃO!');
    expect(repairMojibake('Plain English only.')).toBe('Plain English only.');
    expect(repairMojibake('One Ãº by accident')).toBe('One Ãº by accident');
  });

  it('is applied when a file is read', () => {
    const bytes = new TextEncoder().encode(
      '1\n00:00:01,000 --> 00:00:02,000\nAÃ§Ã£o Ã© vocÃª Ãºnico\n',
    );
    expect(decodeSubtitleBytes(bytes.buffer as ArrayBuffer)).toContain('Ação é você único');
  });
});

describe('politeFetch', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('asks again after "too many requests" and returns the good answer', async () => {
    vi.useFakeTimers();
    let calls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        ++calls === 1
          ? new Response('', { status: 429, headers: { 'Retry-After': '1' } })
          : new Response('ok'),
      ),
    );
    const pending = politeFetch('https://x/1', new AbortController().signal);
    await vi.advanceTimersByTimeAsync(1100);
    expect((await pending).status).toBe(200);
    expect(calls).toBe(2);
  });

  it('gives up after two repeats and hands back the refusal', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 429 })),
    );
    const pending = politeFetch('https://x/1', new AbortController().signal);
    await vi.advanceTimersByTimeAsync(10_000);
    expect((await pending).status).toBe(429);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('keeps no more than three downloads going at once', async () => {
    let running = 0;
    let most = 0;
    const releases: (() => void)[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            running++;
            most = Math.max(most, running);
            releases.push(() => {
              running--;
              resolve(new Response('ok'));
            });
          }),
      ),
    );
    const signal = new AbortController().signal;
    const all = Promise.all(
      Array.from({ length: 8 }, (_, i) => politeFetch(`https://x/${i}`, signal)),
    );
    for (let i = 0; i < 8; i++) {
      await Promise.resolve();
      await new Promise((r) => setTimeout(r, 0));
      releases.shift()?.();
    }
    await all;
    expect(most).toBeLessThanOrEqual(3);
  });
});

describe('cueTime with a delay that changes', () => {
  it('uses the delay of the stretch the video is in', () => {
    const timing = {
      scale: 1,
      offset: 0,
      parts: [
        { from: 0, offset: 0 },
        { from: 370, offset: -25 },
      ],
    };
    expect(cueTime(100, timing)).toBe(100);
    expect(cueTime(400, timing)).toBe(425);
  });
});
