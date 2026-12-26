import { afterEach, describe, expect, it, vi } from 'vitest';
import { audioLangsOf, fileSpeaks, otherAudioLangs, sourcesSpeaking } from './audioSources';
import { audioIndexFor, saveAudioPick, startingAudio, wantedAudioOf } from './audioTrack';
import { audioCandidates, dependable, rankStreams, type Candidate } from './ranking';

const s = (title: string, href = title): Candidate => ({
  href,
  kind: 'torrent',
  name: 'Torrentio\n1080p',
  title,
  source: 'Torrentio',
  torrent: { infoHash: href, fileIdx: 0, trackers: [] },
});
const plain = s('Film.2010.1080p.BluRay.x264.AAC-YTS\n👤 900 💾 2 GB ⚙️ YTS');
const dub = s('Film 2010 1080p Dublado x264 AAC\n👤 20 💾 2 GB ⚙️ Comando\n🇵🇹');
const multi = s('Film.2010.MULTi.VFF.1080p.x264.AAC\n👤 36 💾 4 GB ⚙️ Torrent9\nMulti Audio / 🇫🇷');
const subs = s('Film 2010 1080p x264 AAC\n👤 500 💾 4 GB\nMulti Subs / 🇬🇧 / 🇵🇹 / 🇫🇷');

describe('what a source speaks', () => {
  it('is read from flags and words, else it is the original', () => {
    expect(audioLangsOf(plain, 'en')).toEqual(['en']);
    expect(audioLangsOf(dub, 'en')).toEqual(['pt']);
    expect(audioLangsOf(multi, 'en')).toEqual(['fr', 'en']);
  });
  it('offers only what the file playing lacks, the app languages first', () => {
    expect(otherAudioLangs([plain, multi, dub], ['eng'], 'en', ['pt', 'pt-BR', 'en'])).toEqual([
      'pt',
      'fr',
    ]);
  });
  it('tries those that probably only have the subtitles last', () => {
    expect(sourcesSpeaking([subs, plain, dub], 'pt', 'en')).toEqual([dub, subs]);
  });
  it('is checked against the tracks of the opened file', () => {
    const t = (lang: string | null) => ({ codec: 'aac', channels: 2, lang });
    expect(fileSpeaks({ audio: [t('eng'), t('pob')] }, 'pt')).toBe(true);
    expect(fileSpeaks({ audio: [t('eng')] }, 'pt')).toBe(false);
    expect(fileSpeaks({ audio: [t(null)] }, 'pt')).toBe(true);
    expect(fileSpeaks({ audio: [] }, 'pt')).toBe(false);
    expect(audioIndexFor({ audio: [t('eng'), t('pob')] }, { lang: 'pt', index: -1 }, 'en')).toBe(1);
  });
});

describe('ranking with an audio language chosen', () => {
  const ctx = {
    bandwidthMbps: 20,
    canPlayHevc: false,
    canPlaySurround: false,
    serverAvailable: true,
  };
  it('puts a source that has it first; without a choice, the original', () => {
    expect(rankStreams([plain, dub], ctx)[0]!.href).toBe(plain.href);
    expect(rankStreams([plain, dub], { ...ctx, wantedAudio: 'pt' })[0]!.href).toBe(dub.href);
  });
  it('the film’s own language is not a special choice', () => {
    expect(wantedAudioOf({ lang: 'eng', index: 1 }, 'en')).toBeNull();
    expect(wantedAudioOf({ lang: 'por', index: 0 }, 'en')).toBe('pt');
    expect(wantedAudioOf(null, 'en')).toBeNull();
  });
  it('opens the best source of a language, the same whatever is wanted now', () => {
    const cam = s('Film 2010 CAM 1080p Dublado x264\n👤 90\n🇵🇹');
    const lonely = s('Film 2010 1080p Dublado x264 AAC\n👤 1 ⚙️ Other\n🇵🇹');
    const all = [plain, cam, lonely, dub];
    for (const wantedAudio of [null, 'pt', 'fr']) {
      const found = audioCandidates(rankStreams(all, { ...ctx, wantedAudio }), 'pt', 'en');
      expect(found.map((x) => x.href)).toEqual([dub.href, lonely.href, cam.href]);
      expect(found.map(dependable)).toEqual([true, false, false]);
    }
  });
});

describe('the audio preferred for every title', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('is off by default and gives way to what was chosen for the title', () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
    });
    expect(startingAudio('movie:1')).toBeNull();
    kept.set('cp.player.prefs', JSON.stringify({ audioLang: 'pt' }));
    expect(startingAudio('movie:1')).toEqual({ lang: 'pt', index: -1 });
    saveAudioPick('movie:1', { lang: 'eng', index: 0 });
    expect(startingAudio('movie:1')).toEqual({ lang: 'eng', index: 0 });
  });
});
