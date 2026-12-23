/**
 * "I Am Frankie": the episode that showed subtitles lining up late, early or not at all. The
 * lines are the real timings of its English track (test/fixtures); the audio is built from
 * them, so the answer is known exactly. What is checked is what the viewer saw go wrong:
 * subtitles from another source, off by seconds, must be put right from the first minute of
 * the film, and never moved by a wrong guess.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  confirmDelay,
  findDelay,
  fitQuick,
  ONSET_BIAS_SEC,
  QUICK_WINDOW,
  quickAlign,
  refCuesOf,
  refAnswer,
  refDelay,
  refLines,
  vttCues,
  type Cue,
  type SpeechWindow,
} from '../src/sync.ts';

const fixture = JSON.parse(
  readFileSync(new URL('./fixtures/i-am-frankie-s01-cues.json', import.meta.url), 'utf8'),
) as { cues: Cue[] };
const truth = fixture.cues;
const DURATION = 1361;
/**
 * Lines are timed to appear before the voice: measured on this very episode, the voice is
 * heard 0.7 s after the line starts.
 */
const VOICE_LAG = 0.7;

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The first `seconds` of the film's audio: voice where the true lines are (and a little
 * background noise everywhere), as 8 kHz mono 16-bit.
 */
function filmAudio(seconds: number, seed = 5): Buffer {
  const pcm = Buffer.alloc(8000 * seconds * 2);
  const r = rng(seed);
  let line = 0;
  for (let i = 0; i < 8000 * seconds; i++) {
    const t = i / 8000;
    while (line < truth.length && truth[line]![1] < t) line++;
    const talking = line < truth.length && t >= truth[line]![0] + VOICE_LAG;
    const x = (talking ? 8000 * Math.sin(i * 0.3) : 0) + (r() - 0.5) * 80;
    pcm.writeInt16LE(Math.round(x), i * 2);
  }
  return pcm;
}

/** The subtitle file as another source would have it: every line `delay` seconds early. */
const subtitlesLate = (delay: number): Cue[] => truth.map(([s, e]) => [s - delay, e - delay]);

describe('I Am Frankie: subtitles from another source', () => {
  const audio = filmAudio(120);

  // Delays seen in practice: a few seconds either way, an ad break, a recap cut.
  for (const delay of [-35, -20, -7, -3.4, 0.5, 2, 6.2, 12]) {
    it(`are put right when ${delay} s off, from the first two minutes of the film`, () => {
      const r = quickAlign(audio, 0, subtitlesLate(delay), DURATION);
      assert.ok(r, 'an answer within two minutes');
      assert.equal(r.scale, 1);
      // Lines may come out a little late, never early: that is what the offset keeps.
      const error = r.offset - delay;
      assert.ok(
        error >= -0.15 && error <= 0.3,
        `${delay} s off came out as ${r.offset.toFixed(2)} s (error ${error.toFixed(2)} s)`,
      );
    });
  }

  it('keep to the exact fit the offset constant is calibrated for', () => {
    // The voice comes 0.7 s after each line; 0.6 of that is taken back, so lines stay 0.1 s late.
    const r = quickAlign(audio, 0, subtitlesLate(3), DURATION)!;
    assert.ok(Math.abs(r.offset - (3 + VOICE_LAG - ONSET_BIAS_SEC)) < 0.2, String(r.offset));
  });

  it('are left alone when already right', () => {
    const r = quickAlign(audio, 0, subtitlesLate(0), DURATION)!;
    assert.ok(Math.abs(r.offset) <= 0.3, `moved a right subtitle by ${r.offset}`);
  });

  it('are not moved by a guess from too little audio', () => {
    assert.equal(quickAlign(filmAudio(30), 0, subtitlesLate(6.2), DURATION), null);
  });

  it('are not moved when they belong to another episode', () => {
    // Lines at other moments: no delay makes them fit, so there must be no answer.
    const r = rng(11);
    const other: Cue[] = [];
    let t = 3;
    while (t < 1300) {
      const len = 1 + r() * 3;
      other.push([t, t + len]);
      t += len + 0.5 + r() * 6;
    }
    const answer = quickAlign(audio, 0, other, DURATION);
    assert.ok(
      answer === null || answer.confidence < 0.5,
      `an episode that is not this one was fitted: ${JSON.stringify(answer)}`,
    );
  });

  it('already right: confirmed from the first minute, so they are shown early', () => {
    assert.equal(confirmDelay(filmAudio(60), 0, subtitlesLate(0), 0), true);
  });

  it('the delay measured before is confirmed from a minute of the next stretch', () => {
    assert.equal(confirmDelay(filmAudio(60), 0, subtitlesLate(6.2), 6.2), true);
  });

  for (const delay of [-35, -15, -6.2, -2, 2, 6.2, 30]) {
    it(`${delay} s off is never confirmed as right`, () => {
      assert.equal(confirmDelay(filmAudio(90), 0, subtitlesLate(delay), 0), false);
    });
  }

  it('nothing is confirmed from less than a minute', () => {
    assert.equal(confirmDelay(filmAudio(45), 0, subtitlesLate(0), 0), false);
  });

  it('are put right as well when the viewer starts further in', () => {
    // Skipping ahead: the audio read starts at 300 s, the subtitles still run from 0.
    const from = 300;
    const seconds = 120;
    const pcm = Buffer.alloc(8000 * seconds * 2);
    const r = rng(2);
    for (let i = 0; i < 8000 * seconds; i++) {
      const t = from + i / 8000;
      const talking = truth.some(([s, e]) => t >= s + VOICE_LAG && t < e);
      pcm.writeInt16LE(
        Math.round((talking ? 8000 * Math.sin(i * 0.3) : 0) + (r() - 0.5) * 80),
        i * 2,
      );
    }
    const result = quickAlign(pcm, from, subtitlesLate(-4.5), DURATION);
    assert.ok(result, 'an answer in the middle of the episode');
    assert.ok(Math.abs(result.offset - -4.5) <= 0.4, `came out as ${result.offset}`);
  });
});

describe('I Am Frankie: the real audio of two episodes', () => {
  type Episode = {
    note: string;
    scale: number;
    cues: Cue[];
    windows: { start: number; speech: string }[];
  };
  const data = JSON.parse(
    readFileSync(new URL('./fixtures/i-am-frankie-speech.json', import.meta.url), 'utf8'),
  ) as { episodes: Episode[] };
  const windowsOf = (e: Episode, from: number, seconds: number): SpeechWindow[] =>
    e.windows
      .filter((w) => w.start >= from && w.start + QUICK_WINDOW.seconds <= from + seconds)
      .map((w) => ({
        start: w.start,
        speech: Float64Array.from(Buffer.from(w.speech, 'base64'), (v) => v / e.scale),
      }));
  const late = (cues: Cue[], delay: number): Cue[] => cues.map(([s, e]) => [s - delay, e - delay]);
  const DELAYS = [-37, -15, -3, 0, 6.3, 12, 18, 30, 44];

  for (const [i, e] of data.episodes.entries()) {
    const name = i === 0 ? 'the episode with music under the dialogue' : 'the other episode';
    it(`${name}: never a wrong delay, and right to a fifth of a second`, () => {
      let answered = 0;
      for (const from of [0, 45, 90])
        for (const delay of DELAYS) {
          const r = fitQuick(windowsOf(e, from, 180), late(e.cues, delay), 1366);
          if (!r) continue;
          answered++;
          const error = r.offset - delay;
          assert.ok(
            error > -0.15 && error < 0.3,
            `${delay} s off, from ${from} s, came out as ${r.offset.toFixed(2)} s`,
          );
        }
      // Where the windows disagree there is no answer (the next stretch is measured instead):
      // with music under the dialogue that is often; with clear dialogue, never.
      const tries = 3 * DELAYS.length;
      assert.ok(answered >= (i === 0 ? tries / 4 : tries), `${answered} answers of ${tries}`);
    });

    it(`${name}: subtitles of another episode are not fitted`, () => {
      const other = data.episodes[1 - i]!.cues;
      for (const from of [0, 45, 90])
        assert.equal(fitQuick(windowsOf(e, from, 150), other, 1366), null);
    });
  }

  it('a subtitle made for another cut: both delays, and the cut within a few seconds', () => {
    // 2 s late until 110 s, then 10 s early (a scene the subtitle's version did not have).
    const e = data.episodes[1]!;
    const cut = 110;
    const cues = e.cues.map(([s, x]): Cue => (s < cut ? [s - 2, x - 2] : [s + 10, x + 10]));
    const r = fitQuick(windowsOf(e, 0, 240), cues, 1366);
    assert.ok(r?.parts, `no cut found: ${JSON.stringify(r)}`);
    const [before, after] = r.parts;
    assert.ok(Math.abs(before!.offset - 2) < 0.3, `before the cut: ${before!.offset}`);
    assert.ok(Math.abs(after!.offset - -10) < 0.3, `after the cut: ${after!.offset}`);
    assert.ok(Math.abs(after!.from - cut) < 10, `cut placed at ${after!.from} s`);
  });

  it('with music under the dialogue, a cut is found from the delay in use before it', () => {
    // As in the app: 6.4 s before about 170 s, 8.7 s after; the stretch alone cannot tell, but
    // with the delay measured before it, three windows in a row on the new one are enough.
    const e = data.episodes[0]!;
    const cut = 170;
    const cues = e.cues.map(([s, x]): Cue => (s < cut ? [s - 6.4, x - 6.4] : [s - 8.7, x - 8.7]));
    const r = fitQuick(windowsOf(e, 60, 240), cues, 1366, 60, 6.4);
    assert.ok(r?.parts, `no cut found: ${JSON.stringify(r)}`);
    const after = r.parts.at(-1)!;
    assert.ok(Math.abs(after.offset - 8.7) < 0.3, `after the cut: ${after.offset}`);
    assert.ok(Math.abs(after.from - cut) < 20, `cut placed at ${after.from} s`);
  });

  it('the delay in use is kept when the stretch agrees with it (no cut made up)', () => {
    for (const e of data.episodes)
      for (const delay of DELAYS) {
        const r = fitQuick(windowsOf(e, 0, 240), late(e.cues, delay), 1366, 60, delay);
        assert.equal(r?.parts, undefined, `a cut made up for a subtitle ${delay} s off`);
      }
  });

  it('a subtitle with one delay is never given a cut', () => {
    for (const e of data.episodes)
      for (const delay of DELAYS) {
        const r = fitQuick(windowsOf(e, 0, 240), late(e.cues, delay), 1366);
        assert.equal(r?.parts, undefined, `a cut found in a subtitle ${delay} s off`);
      }
  });

  it('the episode with music under the dialogue: the delay that put lines 43 s off is not found', () => {
    // In the app this episode's subtitles were 6.3 s early; the old fit moved them 37 s the
    // wrong way. From its first two and a half minutes, the fit must say 6.3 or nothing.
    const e = data.episodes[0]!;
    const r = fitQuick(windowsOf(e, 0, 150), late(e.cues, 6.3), 1366);
    assert.ok(r === null || Math.abs(r.offset - 6.3) < 0.3, `came out as ${r?.offset}`);
  });
});

describe('I Am Frankie S2E4: timing from the subtitle track inside the file', () => {
  // After a jump to 13:31 the audio settled nothing in four minutes: a downloaded subtitle a
  // second off from one line to the next, over a soundtrack full of music. The file's own track
  // (which the converter writes for the stretch it converts) settles it from 45 s of lines.
  const s2e4 = JSON.parse(
    readFileSync(new URL('./fixtures/i-am-frankie-s02e04-lines.json', import.meta.url), 'utf8'),
  ) as { subtitles: Cue[]; track: Cue[] };
  const truthAt = (t: number) => (t < 1003 ? 9.2 : 10.2);

  it('reads the delay of each stretch from 45 s of lines, and is never wrong', () => {
    let right = 0;
    let none = 0;
    for (let p = 790; p + 45 <= 1090; p += 5) {
      const d = refDelay(s2e4.subtitles, s2e4.track, p, p + 45);
      if (d === null) none++;
      else {
        assert.ok(Math.abs(d - truthAt(p + 22.5)) <= 0.35, `at ${p} s: ${d} s`);
        right++;
      }
    }
    assert.ok(right >= 3 * none, `${right} right, ${none} without an answer`);
  });

  it('never answers for the subtitles of another episode', () => {
    for (let p = 790; p + 60 <= 1090; p += 10)
      for (const shift of [-300, -100, 0, 100, 300, 500])
        assert.equal(
          refDelay(
            truth.map(([a, b]): Cue => [a + shift, b + shift]),
            s2e4.track,
            p,
            p + 60,
          ),
          null,
          `at ${p} s, moved ${shift} s`,
        );
  });

  it('needs 45 s of lines', () => {
    assert.equal(refDelay(s2e4.subtitles, s2e4.track, 800, 840), null);
  });

  it('reads WebVTT, leaving out lines that are only sounds, and joins overlapping pieces', () => {
    const vtt =
      'WEBVTT\n\n13:11.586 --> 13:13.551\nfor crying out loud!\n\n13:13.655 --> 13:15.862\n[exhales]\nCalm down.\n\n13:16.000 --> 13:17.000\n[music]\n\n1:00:00.000 --> 1:00:01.500\n♪ la la ♪\n';
    assert.deepEqual(vttCues(vtt), [
      [791.586, 793.551],
      [793.655, 795.862],
    ]);
    assert.deepEqual(refCuesOf([vtt, vtt]), vttCues(vtt));
  });

  it('a minute of silence finds no delay', () => {
    assert.equal(findDelay(Buffer.alloc(60 * 16000), 800, s2e4.subtitles), null);
  });
});

describe('I Am Frankie S2E4: each line timed from the track inside the file', () => {
  const s2e4 = JSON.parse(
    readFileSync(new URL('./fixtures/i-am-frankie-s02e04-lines.json', import.meta.url), 'utf8'),
  ) as { subtitles: Cue[]; track: Cue[] };

  it('pairs most lines, one to one, each with a line starting within a second', () => {
    const delay = 9.2;
    const inRange = s2e4.subtitles.filter(([s]) => s + delay >= 800 && s + delay < 990);
    const lines = refLines(s2e4.subtitles, s2e4.track, delay, 800, 990);
    assert.ok(lines.length >= 0.8 * inRange.length, `${lines.length} of ${inRange.length}`);
    assert.equal(new Set(lines.map((l) => l[1])).size, lines.length);
    for (const [asked, start, end] of lines) {
      assert.ok(Math.abs(start - (asked + delay)) <= 1, `${asked}`);
      assert.ok(s2e4.track.some(([a, b]) => a === start && b === end));
    }
    // The lines this moves by more than 0.4 s are the ones one delay could not put right.
    const moved = lines.filter(([asked, start]) => Math.abs(start - (asked + delay)) > 0.4);
    assert.ok(moved.length >= 0.15 * lines.length, `${moved.length} moved`);
  });
});

describe('I Am Frankie S2E4: a cut inside the stretch, from the track inside the file', () => {
  const s2e4 = JSON.parse(
    readFileSync(new URL('./fixtures/i-am-frankie-s02e04-lines.json', import.meta.url), 'utf8'),
  ) as { subtitles: Cue[]; track: Cue[] };

  it('reads both delays, and puts no line on the wrong speech', () => {
    const answer = refAnswer(s2e4.subtitles, s2e4.track, 850, 1090);
    assert.ok(answer);
    assert.ok(Math.abs(answer.offset - 9.2) <= 0.1, `${answer.offset}`);
    const parts = answer.parts ?? [];
    assert.equal(parts.length, 2);
    assert.ok(Math.abs(parts[1]!.offset - 10.2) <= 0.1);
    assert.ok(parts[1]!.from >= 1003 && parts[1]!.from <= 1060, `cut at ${parts[1]!.from}`);
    // The pairing at the true delay of each side, as the truth.
    const right = new Map<number, number>();
    for (const [a, b, d] of [
      [790, 1003, 9.2],
      [1003, 1090, 10.2],
    ] as const)
      for (const [k, s] of refLines(s2e4.subtitles, s2e4.track, d, a, b)) right.set(k, s);
    let known = 0;
    for (const [k, s] of answer.lines)
      if (right.has(k)) {
        known++;
        assert.ok(Math.abs(right.get(k)! - s) <= 0.05, `line at ${k}`);
      }
    assert.ok(known >= 50, `${known} lines`);
  });
});
