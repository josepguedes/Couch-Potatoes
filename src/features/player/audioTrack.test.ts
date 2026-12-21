import { describe, expect, it } from 'vitest';
import { audioIndexFor, originalAudioIndex } from './audioTrack';

const track = (lang: string | null) => ({ codec: 'aac', channels: 2, lang });

describe('originalAudioIndex', () => {
  it('picks the original-language track when a dub comes first', () => {
    expect(originalAudioIndex({ audio: [track('por'), track('eng')] }, 'en')).toBe(1);
    expect(originalAudioIndex({ audio: [track('por'), track('fra'), track('jpn')] }, 'ja')).toBe(2);
  });
  it('keeps the first track when it already is the original, or nothing matches', () => {
    expect(originalAudioIndex({ audio: [track('eng'), track('por')] }, 'en')).toBe(0);
    expect(originalAudioIndex({ audio: [track('por'), track('fra')] }, 'en')).toBe(0);
  });
  it('does nothing for single-track, untagged or unknown cases', () => {
    expect(originalAudioIndex({ audio: [track('por')] }, 'en')).toBe(0);
    expect(originalAudioIndex({ audio: [track(null), track(null)] }, 'en')).toBe(0);
    expect(originalAudioIndex({ audio: [track('por'), track('eng')] }, undefined)).toBe(0);
    expect(originalAudioIndex(null, 'en')).toBe(0);
  });
});

describe("the viewer's audio track", () => {
  const media = {
    audio: [
      { codec: 'aac', channels: 2, lang: 'por' },
      { codec: 'aac', channels: 2, lang: 'eng' },
    ],
  };

  it('is found by language, wherever this file has it', () => {
    expect(audioIndexFor(media, { lang: 'por', index: 1 }, 'en')).toBe(0);
  });

  it('falls back to the original language when the file does not have it', () => {
    expect(audioIndexFor(media, { lang: 'fre', index: 0 }, 'en')).toBe(1);
    expect(audioIndexFor(media, null, 'en')).toBe(1);
  });
});
