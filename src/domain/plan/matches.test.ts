// Remembered food matches (IMP-7, DL-97). Synthetic content only.
import { describe, expect, it } from 'vitest';
import type { DiaryDay } from '../shared/diaryDay';
import type { Id } from '../shared/id';
import type { Instant } from '../shared/instant';
import { applyMatches, carryOver, matchKey, rememberedMatches } from './matches';
import type { DayTemplate, OptionPart, PlanOption } from './plan';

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

describe('what the user added, carried to a new import (owner, DL-98)', () => {
  const template = (key: string, weekdays: number[], mealName: string, options: PlanOption[], byPortion = false) => ({
    key,
    name: key,
    weekdays,
    meals: [
      {
        key: `${key}-m`,
        name: mealName,
        optional: false,
        allowEatenOut: false,
        ...(byPortion && { byPortion: true }),
        components: [{ key: `${key}-c`, selection: { kind: 'chooseOne' } as const, options }],
      },
    ],
  });
  const option = (key: string, text: string, addedOn?: string): PlanOption => ({
    key,
    parts: [part(text)],
    constraints: [],
    ...(addedOn && { addedOn: addedOn as DiaryDay }),
  });

  it('alternatives go to the item sharing a plan option, by portion to the meal of that name, on shared weekdays', () => {
    let n = 0;
    const week = template('week', [0, 1], 'Lunch', [
      option('a', 'rice'),
      option('x', 'quinoa', '2027-01-01'),
      option('y', 'bulgur', '2027-01-02'),
    ]);
    const withKind = {
      ...week,
      meals: week.meals.map((m) => ({
        ...m,
        components: m.components.map((c) => ({ ...c, category: 'carb' as const })),
      })),
    };
    const previous = [withKind, template('fri', [5], 'Dinner', [option('d', 'soup')], true)];
    const imported = [
      template('w2', [1, 2], 'lunch', [option('n1', 'RICE'), option('n2', 'bulgur')]),
      template('f2', [5], 'Dinner', [option('n3', 'stew')]),
      template('s2', [6], 'Lunch', [option('n4', 'rice')]),
    ];
    const { templates, alternatives, byPortion } = carryOver(imported, previous, () => `k${n++}`);
    const lunch = templates[0]?.meals[0]?.components[0];
    expect(lunch?.options.map((o) => [o.key, o.parts[0]?.foodText, o.addedOn ?? null])).toEqual([
      ['n1', 'RICE', null],
      ['n2', 'bulgur', null],
      ['k0', 'quinoa', '2027-01-01'], // bulgur is in the new plan already
    ]);
    expect(lunch?.category).toBe('carb');
    expect(templates[1]?.meals[0]?.byPortion).toBe(true); // an item with no shared option gets nothing
    expect(templates[1]?.meals[0]?.components[0]?.options).toHaveLength(1);
    expect(templates[2]).toBe(imported[2]); // no old template shares Saturday
    expect([alternatives, byPortion]).toEqual([1, 1]);
  });
});
