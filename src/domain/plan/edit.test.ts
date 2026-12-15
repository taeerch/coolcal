// Draft edits for the plan editor (PLN-1, PLN-10, IMP-6, DL-74). Synthetic content only.
import { describe, expect, it } from 'vitest';
import {
  confirmFields,
  editOption,
  firstFlagged,
  locateOption,
  newMeal,
  optionConfidence,
  removeAt,
  reviewCounts,
  setPart,
  toggleWeekday,
} from './edit';
import type { DayTemplate, PlanOption } from './plan';

const option = (key: string, confidence: Record<string, 'parsed' | 'uncertain' | 'missing'>): PlanOption => ({
  key,
  parts: [{ foodText: 'synthetic food', quantity: { kind: 'unquantified' } }],
  constraints: [],
  importInfo: { sourceLine: 'synthetic line', page: 1, confidence },
});

const templates = (): DayTemplate[] => [
  {
    key: 'a',
    name: 'regular',
    weekdays: [0, 1, 2, 3, 4, 6],
    meals: [
      {
        key: 'm',
        name: 'Breakfast',
        optional: false,
        allowEatenOut: false,
        components: [
          {
            key: 'c',
            selection: { kind: 'chooseOne' },
            options: [
              option('o1', { foodText: 'parsed', quantity: 'missing' }),
              option('o2', { quantity: 'uncertain' }),
            ],
          },
        ],
      },
    ],
  },
  { key: 'b', name: 'friday', weekdays: [5], meals: [] },
];

describe('plan edits', () => {
  it('IMP-6: counts what still needs a look, and confirming clears it', () => {
    const ts = templates();
    expect(reviewCounts(ts)).toEqual({ uncertain: 1, missing: 1 });
    const confirmed = editOption(ts, { t: 0, m: 0, c: 0, o: 0 }, (o) => confirmFields(o));
    expect(reviewCounts(confirmed)).toEqual({ uncertain: 1, missing: 0 });
    expect(confirmed[0]?.meals[0]?.components[0]?.options[0]?.importInfo?.sourceLine).toBe('synthetic line');
    expect(ts[0]?.meals[0]?.components[0]?.options[0]?.importInfo?.confidence.quantity).toBe('missing');
  });

  it('editing a field confirms only that field', () => {
    const o = option('o', { foodText: 'uncertain', quantity: 'missing' });
    const edited = setPart(o, 0, { foodText: 'synthetic food', quantity: { kind: 'unlimited' } }, 'quantity');
    expect(edited.importInfo?.confidence).toEqual({ foodText: 'uncertain', quantity: 'parsed' });
    expect(optionConfidence(edited)).toBe('uncertain');
    expect(optionConfidence({ ...o, importInfo: undefined } as unknown as PlanOption)).toBe('parsed');
    expect(confirmFields({ key: 'x', parts: [], constraints: [] })).toEqual({ key: 'x', parts: [], constraints: [] });
  });

  it('PLN-10: a weekday moves between templates instead of being covered twice', () => {
    const moved = toggleWeekday(templates(), 1, 6);
    expect(moved.map((t) => t.weekdays)).toEqual([
      [0, 1, 2, 3, 4],
      [5, 6],
    ]);
    expect(toggleWeekday(moved, 1, 6).map((t) => t.weekdays)).toEqual([[0, 1, 2, 3, 4], [5]]);
  });

  it('new meals start with one empty option; removeAt drops one item', () => {
    const meal = newMeal('k', 'Snack', 'c', 'o');
    expect(meal.components[0]?.options[0]?.parts[0]?.foodText).toBe('');
    expect(removeAt([1, 2, 3], 1)).toEqual([1, 3]);
  });

  it('DL-74: finds an option by key, and the next one to look at (missing before uncertain)', () => {
    const ts = templates();
    expect(locateOption(ts, 'o2')).toEqual({ t: 0, m: 0, c: 0, o: 1 });
    expect(locateOption(ts, 'nope')).toBeUndefined();
    expect(firstFlagged(ts)).toBe('o1');
    const first = editOption(ts, { t: 0, m: 0, c: 0, o: 0 }, (o) => confirmFields(o));
    expect(firstFlagged(first)).toBe('o2');
    expect(firstFlagged(editOption(first, { t: 0, m: 0, c: 0, o: 1 }, (o) => confirmFields(o)))).toBeUndefined();
  });
});
