// Remembered food matches (IMP-7, DL-97). Synthetic content only.
import { describe, expect, it } from 'vitest';
import type { Id } from '../shared/id';
import type { Instant } from '../shared/instant';
import { applyMatches, matchKey, rememberedMatches } from './matches';
import type { DayTemplate, OptionPart } from './plan';

const templateWith = (...parts: OptionPart[]): DayTemplate => ({
  key: 't',
  name: 't',
  weekdays: [0],
  meals: [
    {
      key: 'm',
      name: 'm',
      optional: false,
      allowEatenOut: false,
      components: [{ key: 'c', selection: { kind: 'free' }, options: [{ key: 'o', parts, constraints: [] }] }],
    },
  ],
});
const part = (foodText: string, foodId?: string): OptionPart => ({
  foodText,
  quantity: { kind: 'unquantified' },
  ...(foodId && { foodId: foodId as Id }),
});
const version = (updatedAt: string, ...parts: OptionPart[]) => ({
  updatedAt: updatedAt as Instant,
  dayTemplates: [templateWith(...parts)],
});

describe('remembered food matches (IMP-7, DL-97)', () => {
  it('words match whatever their case, quotes, points or final letters', () => {
    expect(matchKey('  Synthetic "Bread" ')).toBe('synthetic bread');
    expect(matchKey('לחם')).toBe(matchKey('לחמ'));
    expect(matchKey('...')).toBe('');
  });

  it('the latest link of the same words wins; parts with no food or no words are skipped', () => {
    const matches = rememberedMatches([
      version('2027-01-02T00:00:00.000Z', part('bread', 'f2'), part('...', 'f9')),
      version('2027-01-01T00:00:00.000Z', part('Bread', 'f1'), part('oats', 'f3'), part('rice')),
    ]);
    expect([...matches]).toEqual([
      ['bread', 'f2'],
      ['oats', 'f3'],
    ]);
  });

  it('links parts with no food, keeps a link already there, and counts', () => {
    const matches = new Map([['bread', 'f2' as Id]]);
    const { templates, count } = applyMatches(
      [templateWith(part('BREAD'), part('bread', 'f7'), part('oats'))],
      matches,
    );
    expect(templates[0]?.meals[0]?.components[0]?.options[0]?.parts.map((p) => p.foodId)).toEqual([
      'f2',
      'f7',
      undefined,
    ]);
    expect(count).toBe(1);
  });
});
