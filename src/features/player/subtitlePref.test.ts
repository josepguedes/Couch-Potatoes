import { describe, expect, it } from 'vitest';
import { pickSubtitleOption } from './subtitlePref';

const opts = (...ids: string[]) => ids.map((id) => ({ id }));

describe('pickSubtitleOption', () => {
  it('keeps the exact language, so Brazilian Portuguese stays Brazilian', () => {
    expect(pickSubtitleOption(opts('en', 'pt', 'pt-BR'), 'pt-BR', 'pt')).toBe('pt-BR');
    expect(pickSubtitleOption(opts('en', 'pt', 'pt-BR'), 'pt', 'pt')).toBe('pt');
  });

  it('falls back to the same language when the exact one is missing', () => {
    expect(pickSubtitleOption(opts('en', 'pt-BR'), 'pt', 'pt')).toBe('pt-BR');
    expect(pickSubtitleOption(opts('en', 'pt'), 'pt-BR', 'pt')).toBe('pt');
  });

  it('then tries the app language, then English', () => {
    expect(pickSubtitleOption(opts('en', 'pt'), 'fr', 'pt')).toBe('pt');
    expect(pickSubtitleOption(opts('en', 'es'), 'fr', 'pt')).toBe('en');
  });

  it('falls back to Portuguese or English, never straight to another language', () => {
    expect(pickSubtitleOption(opts('es', 'pt-BR', 'en'), 'fr', 'en')).toBe('en');
    expect(pickSubtitleOption(opts('es', 'pt'), 'fr', 'en')).toBe('pt');
  });

  it('is off when the viewer turned subtitles off, and when nothing fits', () => {
    expect(pickSubtitleOption(opts('en', 'pt'), '', 'pt')).toBeNull();
    expect(pickSubtitleOption(opts('es'), 'fr', 'pt')).toBeNull();
    expect(pickSubtitleOption([], 'pt', 'pt')).toBeNull();
  });
});
