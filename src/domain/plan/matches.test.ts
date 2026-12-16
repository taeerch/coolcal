// Remembered food matches (IMP-7, DL-97). Synthetic content only.
import { describe, expect, it } from 'vitest';
import type { Id } from '../shared/id';
import type { Instant } from '../shared/instant';
import { applyMatches, linkSameFood, matchKey, rememberedMatches, sameFoodCount, sameFoodLinked } from './matches';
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

describe('the same food in several meals (owner, DL-105)', () => {
  const parts = (t: DayTemplate) =>
    t.meals.flatMap((m) => m.components.flatMap((c) => c.options.flatMap((o) => o.parts)));
  // A can at dinner, two at lunch, one already linked to another product, and something else.
  const menu = [
    templateWith(
      {
        ...part('Synthetic canned'),
        quantity: { kind: 'amount', amount: { kind: 'exact', value: 1 }, unit: { kind: 'piece', label: 'can' } },
      },
      {
        ...part('synthetic  CANNED'),
        quantity: { kind: 'amount', amount: { kind: 'exact', value: 2 }, unit: { kind: 'piece', label: 'cans' } },
      },
      part('synthetic canned', 'other'),
      part('synthetic rice'),
    ),
  ];

  it('linking one links every part with the same words that had nothing; each keeps its amount', () => {
    const { templates, count } = linkSameFood(menu, 'synthetic canned', undefined, 'canned' as Id);
    expect(count).toBe(2);
    const after = templates[0] ? parts(templates[0]) : [];
    expect(after.map((p) => p.foodId)).toEqual(['canned', 'canned', 'other', undefined]);
    expect(after.map((p) => p.quantity)).toEqual(menu[0] ? parts(menu[0]).map((p) => p.quantity) : []);
    expect(sameFoodCount(templates, 'Synthetic Canned', 'canned' as Id)).toBe(2);
    expect(sameFoodLinked(templates, 'synthetic canned')).toBe('canned');
    expect(sameFoodLinked(templates, 'synthetic rice')).toBeUndefined();
    expect(sameFoodLinked(templates, '...')).toBeUndefined();
  });

  it('a change or an unlink reaches the parts that had the same product, not the others', () => {
    const linked = linkSameFood(menu, 'synthetic canned', undefined, 'canned' as Id).templates;
    const changed = linkSameFood(linked, 'synthetic canned', 'canned' as Id, 'canned2' as Id).templates;
    expect(changed[0] ? parts(changed[0]).map((p) => p.foodId) : []).toEqual([
      'canned2',
      'canned2',
      'other',
      undefined,
    ]);
    const unlinked = linkSameFood(changed, 'synthetic canned', 'canned2' as Id, undefined);
    expect(unlinked.count).toBe(2);
    expect(unlinked.templates[0] ? parts(unlinked.templates[0]).map((p) => 'foodId' in p) : []).toEqual([
      false,
      false,
      true,
      false,
    ]);
    expect(linkSameFood(menu, '', undefined, 'x' as Id).count).toBe(0);
  });
});
