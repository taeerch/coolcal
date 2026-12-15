// Draft edits for the plan editor (PLN-1, PLN-10, IMP-6, DL-74). Synthetic content only.
/* eslint-disable @typescript-eslint/no-non-null-assertion -- fixtures are defined in this file */
import { describe, expect, it } from 'vitest';
import {
  addAlternative,
  confirmFields,
  editLinked,
  editOption,
  firstFlagged,
  locateOption,
  newMeal,
  optionConfidence,
  problemPlaces,
  removeAt,
  replaceOption,
  reviewCounts,
  separatePart,
  setPart,
  toggleWeekday,
  twinsOf,
  type OptionAt,
} from './edit';
import type { DiaryDay } from '../shared/diaryDay';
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

describe('twins on other day types (DL-78), separate parts (DL-79), red marks (DL-80)', () => {
  const part = (foodText: string, quantity: PlanOption['parts'][number]['quantity'] = { kind: 'unquantified' }) => ({
    foodText,
    quantity,
  });
  const cup = { kind: 'amount', amount: { kind: 'exact', value: 1 }, unit: { kind: 'piece', label: 'cup' } } as const;
  const opt = (key: string, ...parts: PlanOption['parts']): PlanOption => ({ key, parts, constraints: [] });
  const day = (key: string, meals: DayTemplate['meals']): DayTemplate => ({ key, name: key, weekdays: [], meals });
  const meal = (key: string, name: string, ...options: PlanOption[][]): DayTemplate['meals'][number] => ({
    key,
    name,
    optional: false,
    allowEatenOut: false,
    components: options.map((o, i) => ({ key: `${key}c${i}`, selection: { kind: 'chooseOne' }, options: o })),
  });
  const week = (): DayTemplate[] => [
    day('regular', [
      meal('r1', 'Lunch', [opt('a', part('rice')), opt('b', part('pasta'))]),
      meal('r2', 'Dinner', [opt('c', part('soup'))]),
    ]),
    day('friday', [
      meal('f1', 'Lunch ', [opt('x', part('bread'))], [opt('a2', part('rice')), opt('b2', part('pasta'))]),
      meal('f2', 'Dinner', [opt('c2', part('fish'))]),
    ]),
  ];

  it('finds the same option in a same-named meal of another day type, by content', () => {
    expect(twinsOf(week(), { t: 0, m: 0, c: 0, o: 1 })).toEqual([{ t: 1, m: 0, c: 1, o: 1 }]);
    expect(twinsOf(week(), { t: 0, m: 1, c: 0, o: 0 })).toEqual([]); // same meal, different food
    expect(twinsOf(week(), { t: 0, m: 5, c: 0, o: 0 })).toEqual([]);
  });

  it('DL-91: an alternative goes at the end of the item, and of the same item on the other day types', () => {
    const quinoa = { ...opt('n', part('quinoa')), addedOn: '2027-01-05' as DiaryDay };
    const ts = addAlternative(week(), { templateKey: 'regular', mealKey: 'r1', componentKey: 'r1c0' }, quinoa)!;
    const foods = (t: number, m: number, c: number) =>
      ts[t]!.meals[m]!.components[c]!.options.map((o) => o.parts[0]!.foodText);
    expect(foods(0, 0, 0)).toEqual(['rice', 'pasta', 'quinoa']);
    expect(foods(1, 0, 1)).toEqual(['rice', 'pasta', 'quinoa']); // Friday's lunch has the same item
    expect(foods(1, 0, 0)).toEqual(['bread']);
    expect(foods(0, 1, 0)).toEqual(['soup']);
    // DL-92: the kind of part, when given, is set on the item and its twin.
    const typed = addAlternative(
      week(),
      { templateKey: 'regular', mealKey: 'r1', componentKey: 'r1c0' },
      quinoa,
      'carb',
    )!;
    expect([typed[0]!.meals[0]!.components[0]!.category, typed[1]!.meals[0]!.components[1]!.category]).toEqual([
      'carb',
      'carb',
    ]);
    expect(ts[0]!.meals[0]!.components[0]!.category).toBeUndefined();
    // A different item on the other day: only here.
    const soup = addAlternative(week(), { templateKey: 'regular', mealKey: 'r2', componentKey: 'r2c0' }, quinoa)!;
    expect(soup[1]!.meals[1]!.components[0]!.options).toHaveLength(1);
    expect(addAlternative(week(), { templateKey: 'regular', mealKey: 'r1', componentKey: 'nope' }, quinoa)).toBe(
      undefined,
    );
  });

  it('an edit applies to the twins too, or only here', () => {
    const rename = (ts: DayTemplate[], at: OptionAt) =>
      editOption(ts, at, (o) => ({ ...o, parts: [part('brown rice')] }));
    const both = editLinked(week(), { t: 0, m: 0, c: 0, o: 0 }, true, rename);
    expect(both[0]!.meals[0]!.components[0]!.options[0]!.parts[0]!.foodText).toBe('brown rice');
    expect(both[1]!.meals[0]!.components[1]!.options[0]!.parts[0]!.foodText).toBe('brown rice');
    const one = editLinked(week(), { t: 0, m: 0, c: 0, o: 0 }, false, rename);
    expect(one[1]!.meals[0]!.components[1]!.options[0]!.parts[0]!.foodText).toBe('rice');
  });

  it('replaces an option by several, in its place', () => {
    const ts = replaceOption(week(), { t: 0, m: 0, c: 0, o: 0 }, [opt('p', part('p')), opt('q', part('q'))]);
    expect(ts[0]!.meals[0]!.components[0]!.options.map((o) => o.key)).toEqual(['p', 'q', 'b']);
  });

  it('takes a part out into its own item after this one, once per meal; the rest is no longer "missing"', () => {
    const flagged: PlanOption = {
      ...opt('k', part('cottage', cup), part('greens')),
      importInfo: { sourceLine: 'l', confidence: { foodText: 'parsed', quantity: 'missing' } },
    };
    const ts = [day('d', [meal('m', 'Lunch', [flagged, { ...flagged, key: 'k2' }], [opt('z', part('bread'))])])];
    const once = separatePart(
      ts,
      { t: 0, m: 0, c: 0, o: 0 },
      1,
      { component: 'nc', option: 'no' },
      { quantity: 'uncertain' },
    );
    const comps = once[0]!.meals[0]!.components;
    expect(comps.map((c) => c.key)).toEqual(['mc0', 'nc', 'mc1']);
    expect(comps[0]!.options[0]!.parts).toEqual([part('cottage', cup)]);
    expect(comps[0]!.options[0]!.importInfo?.confidence.quantity).toBe('parsed');
    expect(comps[1]!.options[0]).toMatchObject({
      key: 'no',
      parts: [part('greens')],
      importInfo: { confidence: { quantity: 'uncertain' } },
    });
    // The meal has the greens already: the second option just loses its part.
    const twice = separatePart(once, { t: 0, m: 0, c: 0, o: 1 }, 1, { component: 'nc2', option: 'no2' });
    expect(twice[0]!.meals[0]!.components).toHaveLength(3);
    expect(twice[0]!.meals[0]!.components[0]!.options[1]!.parts).toEqual([part('cottage', cup)]);
    // Nothing to take out of a one-part option; no import details without them.
    expect(separatePart(twice, { t: 0, m: 0, c: 2, o: 0 }, 0, { component: 'q', option: 'r' })).toEqual(twice);
    const plain = separatePart(
      [day('d', [meal('m', 'L', [opt('k', part('a', cup), part('b'))])])],
      { t: 0, m: 0, c: 0, o: 0 },
      1,
      { component: 'c9', option: 'o9' },
    );
    expect(plain[0]!.meals[0]!.components[1]!.options[0]).toEqual(opt('o9', part('b')));
    expect(plain[0]!.meals[0]!.components[0]!.options[0]).toEqual(opt('k', part('a', cup)));
  });

  it('places the problems that stop activation, with a reason, and the first one to go to', () => {
    const ts = week();
    const places = problemPlaces(ts, [
      { code: 'emptyFoodText', at: 't0.m0.c0.o1.p0' },
      { code: 'noOptions', at: 't1.m1.c0' },
      { code: 'emptyName', at: 't1.m0' },
      { code: 'emptyName', at: 't1' },
      { code: 'weekdayNotCovered', at: 'weekday:5' },
      { code: 'duplicateKey', at: 'templates' },
    ]);
    expect([...places.options]).toEqual([
      ['b', 'emptyFoodText'],
      ['c2', 'noOptions'],
    ]);
    expect([...places.meals]).toEqual([['f1', 'emptyName']]);
    expect([...places.templates]).toEqual([[1, 'emptyName']]);
    expect(places.weekdays).toEqual([{ code: 'weekdayNotCovered', day: 5 }]);
    expect(places.first).toEqual({ kind: 'option', key: 'b' });
    expect(problemPlaces(ts, [{ code: 'weekdayTwice', at: 'weekday:1' }]).first).toEqual({ kind: 'template', t: 0 });
    expect(problemPlaces(ts, [{ code: 'noMeals', at: 't1' }]).first).toEqual({ kind: 'template', t: 1 });
    expect(problemPlaces(ts, [{ code: 'noComponents', at: 't0.m1' }]).first).toEqual({ kind: 'meal', key: 'r2' });
    expect(problemPlaces(ts, []).first).toBeUndefined();
  });
});
