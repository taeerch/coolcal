// The dietitian report's days (DAT-7). Synthetic content only.
import { describe, expect, it } from 'vitest';
import type { Meal } from '../plan/plan';
import type { DiaryDay } from '../shared/diaryDay';
import type { Id } from '../shared/id';
import type { Instant } from '../shared/instant';
import type { DiaryEntry } from './diary';
import { reportDay } from './report';
import { summarizeDay } from './summary';

const at = '2027-01-05T07:00:00.000Z' as Instant;
const meal = (key: string, byPortion = false): Meal => ({
  key,
  name: key,
  optional: false,
  allowEatenOut: true,
  ...(byPortion && { byPortion: true }),
  components: [
    {
      key: 'c',
      selection: { kind: 'chooseOne' },
      options: [{ key: 'o', parts: [{ foodText: 'synthetic', quantity: { kind: 'unquantified' } }], constraints: [] }],
    },
  ],
});
const entry = (n: number, mealKey: string, nutrients: DiaryEntry['nutrients'], over: Partial<DiaryEntry> = {}) =>
  ({
    id: `e${n}` as Id,
    userId: 'u' as Id,
    createdAt: at,
    updatedAt: at,
    diaryDay: '2027-01-05' as DiaryDay,
    loggedAt: at,
    tzOffsetMin: 120,
    kind: 'planned',
    plan: { versionId: 'v' as Id, templateKey: 't', mealKey, componentKey: 'c', optionKey: 'o', partIndex: 0 },
    foodName: 'synthetic',
    actual: { quantity: { kind: 'unquantified' } },
    nutrients,
    ...over,
  }) as DiaryEntry;
const meals = [meal('breakfast'), meal('lunch'), meal('friday', true)];

const g = (value: number) => ({ kind: 'amount', amount: { kind: 'exact', value }, unit: { kind: 'g' } }) as const;
const later = '2027-01-05T09:00:00.000Z' as Instant;

describe('reportDay (DAT-7)', () => {
  it('lists each meal with what was eaten, in the order logged; the rest goes outside meals', () => {
    const entries = [
      entry(1, 'breakfast', { energyKcal: 200 }, { loggedAt: later, foodName: 'second' }),
      entry(
        2,
        'breakfast',
        { energyKcal: 100 },
        { foodName: 'first', prescribed: g(100), actual: { quantity: g(100) } },
      ),
      entry(3, 'breakfast', {}, { foodName: 'more', prescribed: g(100), actual: { quantity: g(150) } }),
      entry(4, 'lunch', { energyKcal: 500 }, { kind: 'eatenOut', estimate: true, foodName: 'out', note: 'synthetic' }),
      entry(5, 'friday', {}, { foodName: 'by portion' }),
      entry(6, 'gone', {}, { foodName: 'old meal' }),
      // A food eaten outside meals has no plan reference (CHK-5).
      {
        ...entry(7, 'breakfast', {}, { kind: 'unplanned', foodName: 'snack' }),
        plan: undefined,
      } as unknown as DiaryEntry,
      entry(8, 'breakfast', {}, { foodName: 'deleted', deletedAt: at }),
    ];
    const summary = summarizeDay({
      day: '2027-01-05' as DiaryDay,
      meals,
      entries,
      skippedMeals: [],
      ended: true,
      targets: {},
    });
    const d = reportDay({ summary, meals, entries, waterMl: 750 });
    expect(d.meals.map((m) => [m.name, m.state, m.byPortion, m.lines.map((l) => l.foodName)])).toEqual([
      ['breakfast', 'complete', false, ['first', 'more', 'second']],
      ['lunch', 'eatenOut', false, ['out']],
      ['friday', 'complete', true, ['by portion']],
    ]);
    const [first, more] = d.meals[0]?.lines ?? [];
    expect(first?.planned).toBeUndefined();
    expect(more?.planned).toEqual(g(100));
    expect(d.meals[1]?.lines[0]).toMatchObject({ kind: 'eatenOut', estimate: true, note: 'synthetic' });
    expect(d.outside.map((l) => l.foodName)).toEqual(['old meal', 'snack']);
    expect(d.waterMl).toBe(750);
  });
});
