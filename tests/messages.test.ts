import { describe, expect, it } from 'vitest';
import { MESSAGES, translator } from '../web/src/lib/messages.ts';

describe('messages', () => {
  it('fills placeholders and leaves unknown ones visible', () => {
    const t = translator('en');

    expect(t('privacy.project', { n: 3 })).toBe('Project 3');
    expect(t('privacy.project')).toBe('Project {n}');
  });

  it('has the same placeholders in Spanish and English', () => {
    const names = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1] ?? '').sort();
    const mismatched = Object.keys(MESSAGES.en).filter((key) => {
      const k = key as keyof typeof MESSAGES.en;
      return names(MESSAGES.en[k]).join() !== names(MESSAGES.es[k]).join();
    });

    expect(mismatched).toEqual([]);
  });
});
