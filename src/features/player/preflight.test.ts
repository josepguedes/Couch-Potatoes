import { describe, expect, it } from 'vitest';
import { audioVerdict, subtitlesSettled } from './preflight';

describe('audioVerdict', () => {
  it('is fine when the file has sound and the browser decodes it', () => {
    expect(audioVerdict({ fileHasAudio: true, decoded: true })).toBe('ok');
  });
  it('treats "unknown" as fine, so a browser that cannot say never blocks playback', () => {
    expect(audioVerdict({ fileHasAudio: null, decoded: null })).toBe('ok');
  });
  it('flags a file with no audio track', () => {
    expect(audioVerdict({ fileHasAudio: false, decoded: null })).toBe('none');
  });
  it('flags audio the browser cannot decode', () => {
    expect(audioVerdict({ fileHasAudio: true, decoded: false })).toBe('undecodable');
  });
});

describe('subtitlesSettled', () => {
  const base = {
    wanted: true,
    synced: true,
    exploring: false,
    status: null,
    hasActiveFile: true,
    fileLoaded: true,
    fileFailed: false,
  } as const;

  it('does not wait when subtitles are off', () => {
    expect(subtitlesSettled({ ...base, wanted: false, synced: null })).toBe(true);
  });
  it('waits while it is still finding out, or looking at other sources', () => {
    expect(subtitlesSettled({ ...base, synced: null })).toBe(false);
    expect(subtitlesSettled({ ...base, synced: false, exploring: true })).toBe(false);
  });
  it('waits while the file is being chosen or an embedded track is read', () => {
    expect(subtitlesSettled({ ...base, status: 'checking', hasActiveFile: false })).toBe(false);
    expect(subtitlesSettled({ ...base, status: 'extracting' })).toBe(false);
  });
  it('waits for the chosen file to load', () => {
    expect(subtitlesSettled({ ...base, fileLoaded: false })).toBe(false);
  });
  it('is settled once the file is loaded, or could not be', () => {
    expect(subtitlesSettled(base)).toBe(true);
    expect(subtitlesSettled({ ...base, fileLoaded: false, fileFailed: true })).toBe(true);
  });
  it('is settled when no source anywhere has subtitles (search over, no file)', () => {
    expect(
      subtitlesSettled({ ...base, synced: false, hasActiveFile: false, status: 'failed' }),
    ).toBe(true);
  });
});
