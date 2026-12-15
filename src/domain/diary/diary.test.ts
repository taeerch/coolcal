// Diary snapshots and derived meal states (CHK-2, CHK-7, CHK-15). Synthetic content only.
import { describe, expect, it } from 'vitest';
import type { Component, Meal } from '../plan/plan';
import type { DiaryDay } from '../shared/diaryDay';
import type { Id } from '../shared/id';
import type { Instant } from '../shared/instant';
import {
  componentUse,
  loggedQuantity,
  loggedValue,
  mealState,
  optionEntries,
  outsidePlan,
  otherEntries,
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
    // An unplanned entry has no plan reference.
    const noPlan = Object.fromEntries(
      Object.entries(entry(8, { kind: 'unplanned' })).filter(([k]) => k !== 'plan'),
    ) as unknown as DiaryEntry;
    expect(
      otherEntries([entry(1), gone, outElsewhere, outHere, noPlan as DiaryEntry], [meal()]).map((e) => e.id),
    ).toEqual(['e5', 'e6', 'e8']);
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

  it('choose n allows n; a free item is never full while an option is left', () => {
    expect(componentUse(component({ kind: 'chooseN', n: 2 }), logged)).toEqual({ full: true, extra: new Set() });
    expect(componentUse(component({ kind: 'chooseN', n: 3 }), logged).full).toBe(false);
    expect(componentUse(component({ kind: 'free' }), logged)).toEqual({ full: false, extra: new Set() });
  });
});
