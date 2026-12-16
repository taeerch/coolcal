/**
 * Items moved between meals for one day (owner, DL-113): "I ate lunch's rice with dinner today". A move belongs to
 * the day, never to the plan. Entries keep pointing at the item's place in the plan (its meal and keys), so
 * logging, alternatives and the product chosen last keep working; the day only shows and counts the item in the
 * meal it was moved to. One record per diary day holds the day's moves (DATA_MODEL `DayRecord`).
 */
import type { Component, Meal } from '../plan/plan';
import type { DiaryDay } from '../shared/diaryDay';
import type { RecordMeta } from '../shared/record';
import type { DiaryEntry } from './diary';

/** An item of `fromMealKey` eaten with `toMealKey` on the day. */
export interface ItemMove {
  readonly componentKey: string;
  readonly fromMealKey: string;
  readonly toMealKey: string;
}

/** What is kept about one diary day. Its other fields (CHK-9 notes, CHK-12 "fully logged") come later. */
export interface DayRecord extends RecordMeta {
  readonly diaryDay: DiaryDay;
  readonly moves: readonly ItemMove[];
}

export const MAX_MOVES = 60;

/** The day's moves after moving one item: a move back to its own meal undoes it, another move replaces it. */
export function withMove(moves: readonly ItemMove[], move: ItemMove): ItemMove[] {
  const others = moves.filter((m) => !(m.componentKey === move.componentKey && m.fromMealKey === move.fromMealKey));
  return move.toMealKey === move.fromMealKey ? others : [...others, move];
}

/** An item where the day shows it, with the meal the plan has it in. */
export interface PlacedItem {
  readonly component: Component;
  /** The item's meal in the plan: logging uses its keys */
  readonly home: Meal;
}

export interface ArrangedMeal {
  readonly meal: Meal;
  /** Its own items not moved away, in the plan's order, then the items moved into it, in the plan's order */
  readonly items: readonly PlacedItem[];
}

/** The moves that still fit the day's meals: both meals there, and the item in its meal (a plan may change). */
function validMoves(meals: readonly Meal[], moves: readonly ItemMove[]): Map<string, string> {
  const byKey = new Map(meals.map((m) => [m.key, m]));
  const out = new Map<string, string>();
  for (const m of moves) {
    const from = byKey.get(m.fromMealKey);
    if (!from || !byKey.has(m.toMealKey) || m.toMealKey === m.fromMealKey) continue;
    if (!from.components.some((c) => c.key === m.componentKey)) continue;
    out.set(`${m.fromMealKey}/${m.componentKey}`, m.toMealKey);
  }
  return out;
}

/** "homeMealKey/componentKey" → the meal the item was moved to; only valid moves. */
export type Placement = ReadonlyMap<string, string>;

export const placementOf = (meals: readonly Meal[], moves: readonly ItemMove[]): Placement => validMoves(meals, moves);

/** The meal an entry counts in on the day: where its item was moved, else its own. */
export function placedMealKey(entry: Pick<DiaryEntry, 'plan'>, placement: Placement): string | undefined {
  const ref = entry.plan;
  if (!ref) return undefined;
  if ('componentKey' in ref) return placement.get(`${ref.mealKey}/${ref.componentKey}`) ?? ref.mealKey;
  return ref.mealKey;
}

/** The day's meals with their items where the day has them (DL-113). */
export function arrangeMeals(meals: readonly Meal[], moves: readonly ItemMove[]): ArrangedMeal[] {
  const placement = validMoves(meals, moves);
  const where = (home: Meal, c: Component) => placement.get(`${home.key}/${c.key}`) ?? home.key;
  return meals.map((meal) => ({
    meal,
    items: [
      ...meal.components.filter((c) => where(meal, c) === meal.key).map((component) => ({ component, home: meal })),
      ...meals.flatMap((home) =>
        home === meal
          ? []
          : home.components.filter((c) => where(home, c) === meal.key).map((component) => ({ component, home })),
      ),
    ],
  }));
}

/** A meal as the day has it: its items where they were moved, for working out its state (CHK-7). */
export const asDayMeal = (a: ArrangedMeal): Meal => ({ ...a.meal, components: a.items.map((i) => i.component) });
