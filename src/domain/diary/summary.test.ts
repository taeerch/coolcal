// Day and period summaries for History (DIA-1, DIA-3, DIA-4). Synthetic content only.
import { describe, expect, it } from 'vitest';
import type { Meal } from '../plan/plan';
import type { DiaryDay } from '../shared/diaryDay';
import type { Id } from '../shared/id';
import type { Instant } from '../shared/instant';
import type { DiaryEntry } from './diary';
import { summarizeDay, summarizePeriod } from './summary';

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
const targets = {
  energyKcal: { ideal: 1800, source: 'manual' },
  protein: { min: 90, max: 110, source: 'manual' },
} as const;
const day = (d: string, entries: DiaryEntry[], skipped: string[] = []) =>
  summarizeDay({ day: d as DiaryDay, meals, entries, skippedMeals: skipped, ended: true, targets });
const full = { energyKcal: 900, protein: 50, carbohydrate: 100, fat: 20 };

describe('history summaries (DIA-1, DIA-3, DIA-4)', () => {
  it('a day: its totals, a meal by portion left out (DL-96), and the state of each meal', () => {
    const d = day('2027-01-05', [entry(1, 'breakfast', full), entry(2, 'friday', full)], ['lunch']);
    expect(d.logged).toBe(true);
    expect(d.totals.energyKcal).toEqual({ value: 900, incomplete: false });
    expect(d.meals.map((m) => m.state)).toEqual(['complete', 'skipped', 'complete']);
    const empty = day('2027-01-04', [entry(3, 'breakfast', full, { deletedAt: at })]);
    expect(empty.logged).toBe(false);
    expect(empty.meals.map((m) => m.state)).toEqual(['notStarted', 'notStarted', 'notStarted']);
  });

  it('a period: averages over logged days only, days on target, and meals by state', () => {
    const p = summarizePeriod([
      day('2027-01-03', [entry(1, 'breakfast', full), entry(2, 'lunch', full)]), // 1,800 kcal, 100 g protein
      day('2027-01-04', [entry(3, 'breakfast', full)]), // 900 kcal, 50 g: below
      day('2027-01-05', [entry(4, 'breakfast', { ...full, protein: null })]), // protein unknown
      day('2027-01-06', []), // no data
    ]);
    expect(p).toMatchObject({ days: 4, logged: 3 });
    expect(p.average.energyKcal).toEqual({ value: 1200, incomplete: false });
    expect(p.average.protein.incomplete).toBe(true);
    expect(p.targets.energyKcal).toEqual({ met: 1, known: 3, of: 3 });
    expect(p.targets.protein).toEqual({ met: 1, known: 2, of: 3 });
    expect(p.targets.fat).toBeUndefined();
    expect(p.meals).toEqual({ complete: 4, skippedAuto: 5 }); // meals left unmarked on days that ended
  });

  it('a period with nothing logged has no averages to speak of', () => {
    const p = summarizePeriod([day('2027-01-06', [])]);
    expect(p).toMatchObject({ days: 1, logged: 0, targets: {}, meals: {} });
    expect(p.average.energyKcal.value).toBe(0);
  });
});
