// Items eaten with another meal of the day (owner, DL-113). Synthetic content only.
import { describe, expect, it } from 'vitest';
import type { Component, Meal } from '../plan/plan';
import type { DiaryDay } from '../shared/diaryDay';
import type { Id } from '../shared/id';
import type { Instant } from '../shared/instant';
import { arrangeMeals, asDayMeal, placedMealKey, placementOf, withMove, type ItemMove } from './arrange';
import { mealEntries, mealState, type DiaryEntry } from './diary';
import { reportDay } from './report';
import { summarizeDay } from './summary';

const at = '2027-01-05T07:00:00.000Z' as Instant;
const item = (key: string): Component => ({
  key,
  selection: { kind: 'chooseOne' },
  options: [
    { key: `${key}o`, parts: [{ foodText: `food ${key}`, quantity: { kind: 'unquantified' } }], constraints: [] },
  ],
});
const meal = (key: string, ...items: string[]): Meal => ({
  key,
  name: `meal ${key}`,
  optional: false,
  allowEatenOut: true,
  components: items.map(item),
});
// Breakfast has a1 and a2, lunch b1, dinner d1.
const meals = [meal('a', 'a1', 'a2'), meal('b', 'b1'), meal('d', 'd1')];
const entry = (n: number, mealKey: string, componentKey?: string): DiaryEntry =>
  ({
    id: `e${n}` as Id,
    userId: 'u' as Id,
    createdAt: at,
    updatedAt: at,
    diaryDay: '2027-01-05' as DiaryDay,
    loggedAt: at,
    tzOffsetMin: 120,
    kind: componentKey ? 'planned' : 'unplanned',
    plan: componentKey
      ? { versionId: 'v' as Id, templateKey: 't', mealKey, componentKey, optionKey: `${componentKey}o`, partIndex: 0 }
      : { versionId: 'v' as Id, templateKey: 't', mealKey },
    foodName: 'synthetic',
    actual: { quantity: { kind: 'unquantified' } },
    nutrients: { energyKcal: 100 },
  }) as DiaryEntry;
const move = (componentKey: string, fromMealKey: string, toMealKey: string): ItemMove => ({
  componentKey,
  fromMealKey,
  toMealKey,
});
const keys = (moves: readonly ItemMove[]) =>
  arrangeMeals(meals, moves).map((a) => [a.meal.key, a.items.map((i) => `${i.home.key}/${i.component.key}`)]);

describe('items eaten with another meal (DL-113)', () => {
  it('a move shows the item in the other meal, after its own items; the plan keeps it where it was', () => {
    expect(keys([move('a2', 'a', 'd')])).toEqual([
      ['a', ['a/a1']],
      ['b', ['b/b1']],
      ['d', ['d/d1', 'a/a2']],
    ]);
    expect(meals[0]?.components.map((c) => c.key)).toEqual(['a1', 'a2']);
    // Two items from different meals into one: in the plan's order.
    expect(keys([move('b1', 'b', 'a'), move('d1', 'd', 'a')])[0]).toEqual(['a', ['a/a1', 'a/a2', 'b/b1', 'd/d1']]);
  });

  it('moving again replaces the move, and moving back to its own meal removes it', () => {
    const one = withMove([], move('a2', 'a', 'b'));
    expect(one).toEqual([move('a2', 'a', 'b')]);
    const two = withMove(one, move('a2', 'a', 'd'));
    expect(two).toEqual([move('a2', 'a', 'd')]);
    expect(withMove(two, move('a2', 'a', 'a'))).toEqual([]);
    expect(withMove([move('b1', 'b', 'a')], move('a2', 'a', 'b'))).toHaveLength(2);
  });

  it('a move that no longer fits the day (a meal or the item gone from the plan) is left out', () => {
    expect(keys([move('a2', 'a', 'gone'), move('zz', 'a', 'b'), move('a1', 'x', 'b'), move('a1', 'a', 'a')])).toEqual(
      keys([]),
    );
    expect(placementOf(meals, [move('a2', 'a', 'gone')]).size).toBe(0);
  });

  it("an entry counts in the meal its item was moved to; a meal's own additions stay with it", () => {
    const placement = placementOf(meals, [move('a2', 'a', 'd')]);
    expect(placedMealKey(entry(1, 'a', 'a2'), placement)).toBe('d');
    expect(placedMealKey(entry(2, 'a', 'a1'), placement)).toBe('a');
    expect(placedMealKey(entry(3, 'a'), placement)).toBe('a');
    expect(placedMealKey({}, placement)).toBeUndefined();
    const entries = [entry(1, 'a', 'a2'), entry(2, 'a', 'a1'), entry(3, 'a')];
    expect(mealEntries(entries, 'd', placement).map((e) => e.id)).toEqual(['e1']);
    expect(mealEntries(entries, 'a', placement).map((e) => e.id)).toEqual(['e2', 'e3']);
  });

  it("a meal's state counts its items where the day has them (CHK-7)", () => {
    const moves = [move('a2', 'a', 'd')];
    const placement = placementOf(meals, moves);
    const [a, , d] = arrangeMeals(meals, moves);
    const day = { ended: false, hasEntries: true };
    // a1 eaten: breakfast, now only a1, is complete; a2 eaten with dinner makes dinner partial.
    const entries = [entry(1, 'a', 'a1'), entry(2, 'a', 'a2')];
    expect(a && mealState(asDayMeal(a), entries, false, day, placement)).toBe('complete');
    expect(d && mealState(asDayMeal(d), entries, false, day, placement)).toBe('partial');
    // Without the move, breakfast is complete and dinner not started.
    expect(meals.map((m) => mealState(m, entries, false, day))).toEqual(['complete', 'notStarted', 'notStarted']);
  });

  it("History's summary and the report put the item in the meal it was eaten with", () => {
    const moves = [move('b1', 'b', 'a')];
    const entries = [entry(1, 'a', 'a1'), entry(2, 'a', 'a2'), entry(3, 'b', 'b1')];
    const summary = summarizeDay({
      day: '2027-01-05' as DiaryDay,
      meals,
      entries,
      skippedMeals: [],
      ended: true,
      targets: {},
      moves,
    });
    // Lunch's only item was eaten with breakfast: lunch is "moved", not skipped; dinner was not marked.
    expect(summary.meals.map((m) => m.state)).toEqual(['complete', 'moved', 'skippedAuto']);
    expect(summary.totals.energyKcal.value).toBe(300);
    const report = reportDay({ summary, meals, entries, waterMl: 0, moves });
    expect(report.meals.map((m) => m.lines.length)).toEqual([3, 0, 0]);
    expect(report.outside).toEqual([]);
  });
});
