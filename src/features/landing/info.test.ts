import { describe, expect, it } from 'vitest';
import { en } from '@/i18n/en';
import { pt } from '@/i18n/pt';
import { INFO } from './info';

describe('info pages', () => {
  for (const [kind, sections] of Object.entries(INFO)) {
    it(`${kind}: every text it asks for exists in English and Portuguese`, () => {
      const keys = [`landing.${kind}.title`, `landing.${kind}.sub`];
      for (const s of sections) {
        keys.push(`landing.${kind}.${s.id}.title`);
        if (s.paragraph) keys.push(`landing.${kind}.${s.id}.p`);
        for (let i = 1; i <= (s.bullets ?? 0); i++) keys.push(`landing.${kind}.${s.id}.b${i}`);
      }
      for (const k of keys) {
        expect(en, k).toHaveProperty([k]);
        expect(pt, k).toHaveProperty([k]);
      }
    });
  }
});
