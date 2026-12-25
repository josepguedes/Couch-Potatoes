import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  alignParts,
  alignWindows,
  bestLag,
  RATE,
  followLines,
  sampleAndAlign,
  settled,
  ONSET_BIAS_SEC,
  speechFromPcm,
  voiced,
  subtitleSignal,
  type Cue,
  type SpeechWindow,
} from '../src/sync.ts';

/** Deterministic pseudo-random numbers (mulberry32). */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** ~2 h of dialogue: lines of 1–5 s with irregular gaps. */
function dialogue(seed = 1): Cue[] {
  const r = rng(seed);
  const cues: Cue[] = [];
  let t = 20;
  while (t < 6800) {
    const len = 1 + r() * 4;
    cues.push([t, t + len]);
    t += len + 0.3 + r() * (r() < 0.1 ? 40 : 4);
  }
  return cues;
}

/** What the speech detector would hear if the subtitles were right at (scale, offset). */
function hear(cues: Cue[], scale: number, offset: number, start: number, sec: number, seed = 3) {
  const r = rng(seed);
  const truth = subtitleSignal(
    cues
      .map(([s, e]) => [s * scale + offset, e * scale + offset] as Cue)
      .map(([s, e]) => [Math.max(0, s), Math.max(0, e)] as Cue),
    1,
    8000,
  );
  const w = new Float64Array(sec * RATE);
  for (let i = 0; i < w.length; i++) {
    const v = truth[Math.floor(start * RATE) + i] ?? 0;
    w[i] = r() < 0.15 ? 1 - v : v; // 15 % of frames wrong: music, effects, mumbling
  }
  return w;
}

function clips(cues: Cue[], scale: number, offset: number): SpeechWindow[] {
  const dur = 6900;
  return Array.from({ length: 8 }, (_, i) => {
    const start = dur * (0.06 + (i * 0.82) / 7);
    return { start, speech: hear(cues, scale, offset, start, 90, i + 7) };
  });
}

describe('bestLag', () => {
  it('finds where a short signal sits in a long one', () => {
    const r = rng(9);
    const b = Float64Array.from({ length: 5000 }, () => (r() < 0.4 ? 1 : 0));
    const a = b.slice(1234, 1234 + 800);
    assert.equal(bestLag(a, b).lag, 1234);
    assert.ok(bestLag(a, b).clarity > 1.2);
  });
});

describe('alignWindows', () => {
  const cues = dialogue();

  it('finds a plain delay', () => {
    const r = alignWindows(clips(cues, 1, 2.4), cues, 6900)!;
    assert.equal(r.scale, 1);
    assert.ok(Math.abs(r.offset - 2.4 + ONSET_BIAS_SEC) < 0.05, `offset ${r.offset}`);
    assert.ok(r.confidence >= 0.75);
  });

  it('finds frame-rate drift plus delay (23.976 subtitles on a 25 fps video)', () => {
    const scale = 24000 / 1001 / 25;
    const r = alignWindows(clips(cues, scale, -1.5), cues, 6900)!;
    assert.ok(Math.abs(r.scale - scale) < 1e-9, `scale ${r.scale}`);
    assert.ok(Math.abs(r.offset + 1.5 + ONSET_BIAS_SEC) < 0.05, `offset ${r.offset}`);
  });

  it('leaves subtitles that are already right alone', () => {
    const r = alignWindows(clips(cues, 1, 0), cues, 6900)!;
    assert.equal(r.scale, 1);
    assert.ok(Math.abs(r.offset + ONSET_BIAS_SEC) < 0.05);
  });

  it('gives no answer for subtitles of another film', () => {
    const other = dialogue(42);
    const r = alignWindows(clips(other, 1, 0), cues, 6900);
    assert.ok(r === null || r.confidence < 0.5, JSON.stringify(r));
  });
});

describe('sampleAndAlign', () => {
  const cues = dialogue();
  const run = async (truth: Cue[], scale: number, offset: number) => {
    let read = 0;
    const result = await sampleAndAlign(
      async (start, sec) => {
        read++;
        return hear(truth, scale, offset, start, sec, Math.round(start));
      },
      cues,
      6900,
    );
    return { result, read };
  };

  it('stops after four one-minute clips when they agree, to the twentieth of a second', async () => {
    const scale = 25 / 24;
    const { result, read } = await run(cues, scale, 3.2);
    assert.equal(read, 4);
    assert.ok(Math.abs(result!.scale - scale) < 1e-9);
    assert.ok(Math.abs(result!.offset - 3.2 + ONSET_BIAS_SEC) < 0.05, `offset ${result!.offset}`);
  });

  it('listens to everything before giving up on subtitles of another film', async () => {
    const { result, read } = await run(dialogue(42), 1, 0);
    assert.equal(read, 8);
    assert.ok(result === null || result.confidence < 0.5);
  });
});

describe('speechFromPcm', () => {
  const pcmOf = (voice: (t: number) => number, seconds: number, seed = 5) => {
    const pcm = Buffer.alloc(8000 * seconds * 2);
    const r = rng(seed);
    for (let i = 0; i < 8000 * seconds; i++) {
      const x = voice(i / 8000) * Math.sin(i * 0.3) * 8000 + (r() - 0.5) * 60;
      pcm.writeInt16LE(Math.round(x), i * 2);
    }
    return pcm;
  };

  it('marks voiced bursts and leaves silence alone', () => {
    // 3 s: silence, 1 s of voice, 0.2 s pause, 0.5 s voice, silence.
    const s = voiced(
      speechFromPcm(pcmOf((t) => ((t >= 0.5 && t < 1.5) || (t >= 1.7 && t < 2.2) ? 1 : 0), 3)),
    );
    assert.equal(s[30], 0);
    assert.equal(s[100], 1);
    assert.equal(s[165], 0, 'the pause is a pause');
    assert.equal(s[200], 1);
    assert.equal(s[280], 0);
  });

  it('does not take loud noise for a voice', () => {
    const pcm = Buffer.alloc(8000 * 3 * 2);
    const r = rng(9);
    for (let i = 0; i < 8000 * 3; i++) {
      const t = i / 8000;
      const loud = t >= 0.5 && t < 2 ? 9000 : 60; // a rumble or a hiss, as loud as a voice
      pcm.writeInt16LE(Math.round((r() - 0.5) * loud), i * 2);
    }
    const s = voiced(speechFromPcm(pcm));
    const heard = s.reduce((a, b) => a + b, 0);
    assert.ok(heard < 30, `noise heard as voice: ${heard} of 300 frames`);
  });
});

describe('sampleAndAlign by hand', () => {
  it('listens to more of the film only when asked and still unsure', async () => {
    const count = async (thorough: boolean) => {
      let clips = 0;
      await sampleAndAlign(
        async (_start, sec) => {
          clips++;
          return new Float64Array(sec * RATE);
        },
        dialogue(),
        6900,
        undefined,
        thorough,
      );
      return clips;
    };
    assert.equal(await count(false), 8);
    assert.equal(await count(true), 15);
  });
});

describe('alignParts', () => {
  const cues = dialogue(5);
  const film = (at: (t: number) => number) => {
    const r = rng(11);
    const truth = subtitleSignal(
      cues.map(([s, e]) => [Math.max(0, s + at(s)), Math.max(0, e + at(s))] as Cue),
      1,
      1400,
    );
    return truth.map((v) => (r() < 0.2 ? 1 - v : v));
  };

  it('follows a delay that changes after a cut', () => {
    const r = alignParts(
      film((t) => (t < 600 ? 0 : -25)),
      cues,
    )!;
    assert.equal(r.parts?.length, 2);
    assert.ok(Math.abs(r.parts![0]!.offset + ONSET_BIAS_SEC) < 0.1);
    assert.ok(Math.abs(r.parts![1]!.offset + 25 + ONSET_BIAS_SEC) < 0.1);
    assert.ok(Math.abs(r.parts![1]!.from - 575) <= 30, `from ${r.parts![1]!.from}`);
  });

  it('keeps one delay for a file that only is late', () => {
    const r = alignParts(
      film(() => 3.2),
      cues,
    )!;
    assert.equal(r.parts, undefined);
    assert.ok(Math.abs(r.offset - 3.2 + ONSET_BIAS_SEC) < 0.1, `offset ${r.offset}`);
  });

  it('gives no answer for lines that have nothing to do with the film', () => {
    const other = dialogue(99);
    assert.equal(
      alignParts(
        film(() => 0),
        other,
      ),
      null,
    );
  });
});

describe('settled', () => {
  const answer = (agree: number, windows: number, rival = 0) => ({
    scale: 1,
    offset: 0,
    confidence: agree / windows,
    windows,
    rival,
  });
  it('trusts three separate clips that agree, however many say nothing', () => {
    assert.equal(settled(answer(3, 8)), true);
    assert.equal(settled(answer(4, 15, 1)), true);
  });
  it('does not trust two, nor a delay another one rivals', () => {
    assert.equal(settled(answer(2, 8)), false);
    assert.equal(settled(answer(4, 15, 2)), false);
  });
});

describe('followLines', () => {
  /** A voice (150 Hz with harmonics) while someone speaks, near silence otherwise. */
  const voice = (spoken: [number, number][], seconds: number) => {
    const pcm = Buffer.alloc(seconds * 16000);
    for (let i = 0; i < seconds * 8000; i++) {
      const t = i / 8000;
      const on = spoken.some(([s, e]) => t >= s && t < e);
      let v = Math.sin(i * 12.9898) * 0.002;
      if (on) for (let h = 1; h <= 12; h++) v += Math.sin(2 * Math.PI * 150 * h * t) * 0.04;
      pcm.writeInt16LE(Math.round(v * 32767), i * 2);
    }
    return pcm;
  };
  it('follows a delay that grows along the stretch, line by line', () => {
    const starts = [6, 13, 17, 26, 31, 40, 44, 53, 61, 66, 75, 83, 88, 97, 105, 110];
    const spoken = starts.map((s): [number, number] => [s, s + 2]);
    const late = (s: number) => s * 0.01;
    const cues = spoken.map(([s, e]): [number, number] => [s - late(s), e - late(s)]);
    const { lines } = followLines(voice(spoken, 120), 0, cues, () => 0.5);
    assert.equal(lines.length, starts.length);
    // One constant (voices rise a moment after a line appears), whatever the drift.
    const errors = lines.map((l, i) => l[1] - starts[i]!);
    const spread = Math.max(...errors) - Math.min(...errors);
    assert.ok(spread <= 0.4, `spread ${spread}`);
  });
});
