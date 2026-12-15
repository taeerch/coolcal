// Diary snapshots and derived meal states (CHK-2, CHK-7, CHK-15). Synthetic content only.
import { describe, expect, it } from 'vitest';
import type { Component, Meal } from '../plan/plan';
import type { DiaryDay } from '../shared/diaryDay';
import type { Id } from '../shared/id';
import type { Instant } from '../shared/instant';
import {
  asksProduct,
  chosenProduct,
  componentUse,
  countedEntries,
  kcalCap,
  lastChoices,
  lastProduct,
  loggedQuantity,
  loggedValue,
  mealState,
  optionEntries,
  outsidePlan,
  otherEntries,
  additions,
  snacks,
  substitutions,
  type DiaryEntry,
  type PlanRef,
} from './diary';

const at = '2027-01-05T07:00:00.000Z' as Instant;
const g = { kind: 'g' } as const;
const meal = (optional = false): Meal => ({
  key: 'm',
  name: 'Lunch',
  optional,
  allowEatenOut: true,
  components: [
    {
      key: 'c1',
      selection: { kind: 'chooseOne' },
      options: [{ key: 'o1', parts: [{ foodText: 'rice', quantity: { kind: 'unquantified' } }], constraints: [] }],
    },
    {
      key: 'c2',
      selection: { kind: 'chooseOne' },
      options: [{ key: 'o2', parts: [{ foodText: 'salad', quantity: { kind: 'unlimited' } }], constraints: [] }],
    },
  ],
});
const ref = (componentKey: string, optionKey: string, partIndex = 0): PlanRef => ({
  versionId: 'v' as Id,
  templateKey: 't',
  mealKey: 'm',
  componentKey,
  optionKey,
  partIndex,
});
const entry = (n: number, over: Partial<DiaryEntry> = {}): DiaryEntry => ({
  id: `e${n}` as Id,
  userId: 'u' as Id,
  createdAt: at,
  updatedAt: at,
  diaryDay: '2027-01-05' as DiaryDay,
  loggedAt: at,
  tzOffsetMin: 120,
  kind: 'planned',
  plan: ref('c1', 'o1'),
  foodName: 'rice',
  actual: { quantity: { kind: 'unquantified' } },
  nutrients: {},
  ...over,
});
const open = { ended: false, hasEntries: true };
const ended = { ended: true, hasEntries: true };

describe('diary', () => {
  it('CHK-2: one tap logs the plan amount; ranges and bounds log their default number', () => {
    expect(loggedQuantity({ kind: 'amount', amount: { kind: 'range', min: 3, max: 4 }, unit: g })).toEqual({
      kind: 'amount',
      amount: { kind: 'exact', value: 3 },
      unit: g,
    });
    expect(loggedQuantity({ kind: 'amount', amount: { kind: 'upTo', max: 2 }, unit: g })).toMatchObject({
      amount: { value: 2 },
    });
    expect(loggedQuantity({ kind: 'unlimited' })).toEqual({ kind: 'unlimited' });
    expect(
      loggedValue(
        entry(1, { actual: { quantity: { kind: 'amount', amount: { kind: 'exact', value: 150 }, unit: g } } }),
      ),
    ).toBe(150);
    expect(loggedValue(entry(1))).toBeNull();
    expect(loggedValue(undefined)).toBeNull();
  });

  it('finds an option’s live entries in part order', () => {
    const list = [
      entry(1, { plan: ref('c1', 'o1', 1) }),
      entry(2),
      entry(3, { deletedAt: at }),
      entry(4, { plan: ref('c2', 'o2') }),
    ];
    expect(optionEntries(list, 'c1', 'o1').map((e) => e.id)).toEqual(['e2', 'e1']);
  });

  it('CHK-7: not started → partial → complete; skipped and eaten out win', () => {
    expect(mealState(meal(), [], false, open)).toBe('notStarted');
    expect(mealState(meal(), [entry(1)], false, open)).toBe('partial');
    expect(mealState(meal(), [entry(1), entry(2, { plan: ref('c2', 'o2') })], false, open)).toBe('complete');
    expect(mealState(meal(), [entry(1, { deletedAt: at })], false, open)).toBe('notStarted');
    expect(mealState(meal(), [], true, open)).toBe('skipped');
    const out = entry(3, { kind: 'eatenOut', plan: { versionId: 'v' as Id, templateKey: 't', mealKey: 'm' } });
    expect(mealState(meal(), [out], true, open)).toBe('eatenOut');
  });

  it('CHK-7: after the day ends, an unmarked meal is skipped (automatic), unless optional or the day is empty', () => {
    expect(mealState(meal(), [], false, ended)).toBe('skippedAuto');
    expect(mealState(meal(true), [], false, ended)).toBe('notNeeded');
    expect(mealState(meal(), [], false, { ended: true, hasEntries: false })).toBe('notStarted');
  });

  it('entries the day’s plan does not show are listed apart (the plan changed or was deleted)', () => {
    const gone = entry(5, { plan: ref('c9', 'o9') });
    const outElsewhere = entry(6, { kind: 'eatenOut', plan: { versionId: 'v' as Id, templateKey: 't', mealKey: 'x' } });
    const outHere = entry(7, { kind: 'eatenOut', plan: { versionId: 'v' as Id, templateKey: 't', mealKey: 'm' } });
    // A snack has no plan reference: it has its own list (DL-90), not this one.
    const noPlan = Object.fromEntries(
      Object.entries(entry(8, { kind: 'unplanned' })).filter(([k]) => k !== 'plan'),
    ) as unknown as DiaryEntry;
    const mealRef = (mealKey: string) => ({ versionId: 'v' as Id, templateKey: 't', mealKey });
    const addedHere = entry(9, { kind: 'unplanned', plan: mealRef('m') });
    const addedGone = entry(10, { kind: 'unplanned', plan: mealRef('x') });
    const insteadHere = entry(11, { kind: 'substitution', plan: { ...mealRef('m'), componentKey: 'c2' } });
    const insteadGone = entry(12, { kind: 'substitution', plan: { ...mealRef('m'), componentKey: 'c9' } });
    expect(
      otherEntries(
        [entry(1), gone, outElsewhere, outHere, noPlan, addedHere, addedGone, insteadHere, insteadGone],
        [meal()],
      ).map((e) => e.id),
    ).toEqual(['e5', 'e6', 'e10', 'e12']);
  });

  it('DL-76: an amount outside what the plan allows is a change; inside a range or a bound is not', () => {
    const exact = (value: number) => ({ kind: 'amount', amount: { kind: 'exact', value }, unit: g }) as const;
    const plan = (
      amount:
        { kind: 'range'; min: number; max: number } | { kind: 'atLeast'; min: number } | { kind: 'upTo'; max: number },
    ) => ({ kind: 'amount', amount, unit: g }) as const;
    expect(outsidePlan(exact(100), exact(150))).toBe(true);
    expect(outsidePlan(exact(100), exact(90))).toBe(true);
    expect(outsidePlan(exact(100), exact(100))).toBe(false);
    expect(outsidePlan(plan({ kind: 'range', min: 3, max: 4 }), exact(4))).toBe(false);
    expect(outsidePlan(plan({ kind: 'range', min: 3, max: 4 }), exact(5))).toBe(true);
    expect(outsidePlan(plan({ kind: 'atLeast', min: 3 }), exact(9))).toBe(false);
    expect(outsidePlan(plan({ kind: 'upTo', max: 2 }), exact(3))).toBe(true);
    expect(outsidePlan({ kind: 'unlimited' }, exact(3))).toBe(false);
    expect(outsidePlan(undefined, exact(3))).toBe(false);
    expect(outsidePlan(exact(100), { kind: 'unlimited' })).toBe(false);
  });
});

describe('portion used up (owner, DL-81)', () => {
  const component = (selection: Component['selection']): Component => ({
    key: 'c1',
    selection,
    options: ['o1', 'o2', 'o3'].map((key) => ({
      key,
      parts: [{ foodText: key, quantity: { kind: 'unquantified' } }],
      constraints: [],
    })),
  });
  const later = '2027-01-05T08:00:00.000Z' as Instant;
  const logged = [
    entry(1, { plan: ref('c1', 'o2'), loggedAt: later }),
    entry(2, { plan: ref('c1', 'o3') }),
    entry(3, { plan: ref('c1', 'o3', 1) }),
    entry(4, { plan: ref('c1', 'o1'), deletedAt: at }),
    entry(5, { plan: ref('c9', 'o1') }),
  ];

  it('choose one: the first option logged is the portion; any later one is an extra', () => {
    expect(componentUse(component({ kind: 'chooseOne' }), [])).toEqual({ full: false, extra: new Set() });
    expect(componentUse(component({ kind: 'chooseOne' }), logged)).toEqual({ full: true, extra: new Set(['o2']) });
  });

  it('DL-90: a food eaten instead fills the item; every option logged after it is an extra', () => {
    const instead = entry(6, {
      kind: 'substitution',
      plan: { versionId: 'v' as Id, templateKey: 't', mealKey: 'm', componentKey: 'c1' },
    });
    expect(componentUse(component({ kind: 'chooseOne' }), [instead])).toEqual({ full: true, extra: new Set() });
    expect(componentUse(component({ kind: 'chooseOne' }), [instead, ...logged])).toEqual({
      full: true,
      extra: new Set(['o3', 'o2']),
    });
    expect(componentUse(component({ kind: 'chooseOne' }), [{ ...instead, deletedAt: at }]).full).toBe(false);
  });

  it('choose n allows n; a free item is never full while an option is left', () => {
    expect(componentUse(component({ kind: 'chooseN', n: 2 }), logged)).toEqual({ full: true, extra: new Set() });
    expect(componentUse(component({ kind: 'chooseN', n: 3 }), logged).full).toBe(false);
    expect(componentUse(component({ kind: 'free' }), logged)).toEqual({ full: false, extra: new Set() });
  });
});

describe('foods outside the plan (CHK-4, CHK-5, DL-90)', () => {
  const mealRef = (mealKey: string) => ({ versionId: 'v' as Id, templateKey: 't', mealKey });
  const snack = Object.fromEntries(
    Object.entries(entry(1, { kind: 'unplanned' })).filter(([k]) => k !== 'plan'),
  ) as unknown as DiaryEntry;
  const added = entry(2, { kind: 'unplanned', plan: mealRef('m') });
  const instead = entry(3, { kind: 'substitution', plan: { ...mealRef('m'), componentKey: 'c1' } });
  const all = [snack, added, instead, entry(4), { ...added, id: 'e5' as Id, deletedAt: at }];

  it('lists substitutions per item, additions per meal and snacks apart', () => {
    expect(substitutions(all, 'm', 'c1').map((e) => e.id)).toEqual(['e3']);
    expect(substitutions(all, 'm', 'c2')).toEqual([]);
    expect(additions(all, 'm').map((e) => e.id)).toEqual(['e2']);
    expect(snacks(all).map((e) => e.id)).toEqual(['e1']);
  });

  it('a substitution makes its item done for the meal state; an addition alone does not', () => {
    expect(mealState(meal(), [instead], false, open)).toBe('partial');
    expect(mealState(meal(), [added], false, open)).toBe('notStarted');
  });
});

describe('the option chosen last, for the picker (owner, DL-91)', () => {
  it('per item: the latest live planned entry, by day then time', () => {
    const later = '2027-01-05T09:00:00.000Z' as Instant;
    const choices = lastChoices([
      entry(1, { plan: ref('c1', 'o1'), diaryDay: '2027-01-04' as DiaryDay, loggedAt: later }),
      entry(2, { plan: ref('c1', 'o3'), diaryDay: '2027-01-05' as DiaryDay }),
      entry(3, { plan: ref('c1', 'o4'), diaryDay: '2027-01-05' as DiaryDay, deletedAt: later }),
      entry(4, { plan: ref('c2', 'o2') }),
      entry(5, { plan: ref('c2', 'o5'), diaryDay: '2027-01-03' as DiaryDay }),
      entry(6, {
        kind: 'substitution',
        plan: { versionId: 'v' as Id, templateKey: 't', mealKey: 'm', componentKey: 'c2' },
      }),
    ]);
    expect([...choices]).toEqual([
      ['m/c1', 'o3'],
      ['m/c2', 'o2'],
    ]);
  });
});

describe('the product and amount of an unquantified or capped part (CHK-13, DL-95)', () => {
  const grams = (value: number) => ({ kind: 'amount', amount: { kind: 'exact', value }, unit: g }) as const;
  const unit = (label: string) =>
    ({ kind: 'amount', amount: { kind: 'exact', value: 1 }, unit: { kind: 'piece', label } }) as const;
  const portion = { foodText: 'fish', quantity: { kind: 'unquantified' } } as const;
  const capped = { foodText: 'dessert', foodId: 'p' as Id, quantity: unit('unit') };

  it('asks for a product when the part has no amount or its option is capped by calories', () => {
    const cap = [{ kind: 'maxKcalPerItem', kcal: 100 }] as const;
    expect(kcalCap({ constraints: cap })).toBe(100);
    expect(kcalCap({ constraints: [] })).toBeUndefined();
    expect(asksProduct({ constraints: [] }, portion)).toBe(true);
    expect(asksProduct({ constraints: cap }, capped)).toBe(true);
    expect(asksProduct({ constraints: [] }, { quantity: grams(100) })).toBe(false);
  });

  it('a product is chosen when it is not the part’s own food in the part’s own unit', () => {
    expect(chosenProduct(entry(1), portion)).toBe(false); // nothing chosen yet
    expect(chosenProduct(entry(1, { foodId: 'f' as Id, actual: { quantity: grams(120) } }), portion)).toBe(true);
    expect(chosenProduct(entry(2, { foodId: 'p' as Id, actual: { quantity: unit('unit') } }), capped)).toBe(false);
    expect(chosenProduct(entry(2, { foodId: 'p' as Id, actual: { quantity: unit('cup') } }), capped)).toBe(true);
    expect(chosenProduct(entry(2, { foodId: 'p' as Id, actual: { quantity: grams(80) } }), capped)).toBe(true);
    expect(chosenProduct(entry(2, { foodId: 'q' as Id, actual: { quantity: unit('unit') } }), capped)).toBe(true);
    expect(chosenProduct(entry(2, { foodId: 'q' as Id }), capped)).toBe(false); // no amount
  });

  it('the last one used for the same part, by day then time, live and chosen only', () => {
    const where = { mealKey: 'm', componentKey: 'c1', optionKey: 'o1', partIndex: 0 };
    const chosen = (n: number, day: string, over: Partial<DiaryEntry> = {}) =>
      entry(n, { foodId: `f${n}` as Id, actual: { quantity: grams(n * 10) }, diaryDay: day as DiaryDay, ...over });
    const later = '2027-01-05T09:00:00.000Z' as Instant;
    const all = [
      chosen(1, '2027-01-03'),
      chosen(2, '2027-01-04'),
      chosen(3, '2027-01-04', { deletedAt: later, loggedAt: later }),
      chosen(4, '2027-01-04', { plan: ref('c1', 'o9') }),
      chosen(5, '2027-01-04', { plan: ref('c1', 'o1', 1) }),
      chosen(6, '2027-01-04', { kind: 'substitution' }),
      entry(7, { diaryDay: '2027-01-05' as DiaryDay }),
    ];
    expect(lastProduct(all, where, portion)?.id).toBe('e2');
    expect(lastProduct([entry(7)], where, portion)).toBeUndefined();
  });
});

describe('a meal eaten by portion (owner, DL-96)', () => {
  it('its entries and "eaten out" marks are not counted in the day', () => {
    const other = { ...meal(), key: 'f', byPortion: true };
    const friday = entry(2, { plan: { ...ref('c1', 'o1'), mealKey: 'f' } });
    const out = entry(3, { kind: 'eatenOut', plan: { versionId: 'v' as Id, templateKey: 't', mealKey: 'm' } });
    const snack = Object.fromEntries(
      Object.entries(entry(4, { kind: 'unplanned' })).filter(([k]) => k !== 'plan'),
    ) as unknown as DiaryEntry;
    expect(countedEntries([entry(1), friday, out, snack], [meal(), other]).map((e) => e.id)).toEqual(['e1', 'e4']);
  });
});
