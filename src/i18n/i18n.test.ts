import { describe, expect, it } from 'vitest';
import { en } from './en';
import { messages, translate } from './i18n';
import { pt } from './pt';

describe('i18n', () => {
  it('Portuguese has every English key and nothing extra', () => {
    expect(Object.keys(pt).sort()).toEqual(Object.keys(en).sort());
  });

  it('every translation is non-empty', () => {
    for (const dict of Object.values(messages)) {
      for (const value of Object.values(dict)) expect(value.trim()).not.toBe('');
    }
  });

  it('interpolates variables', () => {
    expect(translate('en', 'common.comingInPhase', { phase: 3 })).toBe(
      'This section arrives in phase 3.',
    );
    expect(translate('pt', 'common.comingInPhase', { phase: 3 })).toBe(
      'Esta secção chega na fase 3.',
    );
  });
});
