import { describe, expect, it } from 'vitest';
import { catalogues, format } from './messages';

describe('message catalogue (I18N-1, I18N-3)', () => {
  it('every key has text in both languages', () => {
    for (const key of Object.keys(catalogues.he) as (keyof typeof catalogues.he)[]) {
      expect(catalogues.he[key].trim()).not.toBe('');
      expect(catalogues.en[key].trim()).not.toBe('');
    }
  });

  it('inserted values are isolated, so mixed Hebrew/English text keeps its order', () => {
    expect(format('בשימוש {used} מתוך {quota}', { used: '0.5 MB', quota: '41 GB' })).toBe(
      'בשימוש ⁨0.5 MB⁩ מתוך ⁨41 GB⁩',
    );
  });

  it('unknown placeholders stay visible instead of vanishing', () => {
    expect(format('{a} {b}', { a: 1 })).toBe('⁨1⁩ {b}');
    expect(format('no vars')).toBe('no vars');
  });
});
