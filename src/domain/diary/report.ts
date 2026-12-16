/**
 * The dietitian report (DAT-7, DAT-3): each day of a range as its meals in the plan's order, with what was eaten
 * in each (the plan's amount beside one that was changed), how the meal went, the foods eaten outside meals, the
 * day's totals and the water drunk. Built from the entries' snapshots (NFR-6), so a later change to the plan does
 * not change what a past day says.
 */
import type { NutrientValues } from '../nutrition/nutrients';
import type { Meal } from '../plan/plan';
import type { Quantity } from '../units/quantity';
import { placedMealKey, placementOf, type ItemMove } from './arrange';
import { outsidePlan, type DiaryEntry, type EntryKind, type MealState } from './diary';
import type { DaySummary } from './summary';

export interface ReportLine {
  readonly kind: EntryKind;
  readonly foodName: string;
  readonly actual: Quantity;
  /** The plan's amount, only when the amount eaten is outside it (CHK-8) */
  readonly planned?: Quantity;
  /** An absent or null nutrient is unknown, never 0 (NUT-6) */
  readonly nutrients: NutrientValues;
  /** Values typed in as a guess, for a meal eaten out (CHK-14) */
  readonly estimate: boolean;
  readonly note?: string;
}

export interface ReportMeal {
  readonly name: string;
  readonly state: MealState;
  /** Eaten by portion: its foods are listed but not counted (DL-96) */
  readonly byPortion: boolean;
  readonly lines: readonly ReportLine[];
}

export interface ReportDay {
  readonly summary: DaySummary;
  readonly meals: readonly ReportMeal[];
  /** Foods eaten outside meals, or logged under a meal the day's plan no longer has */
  readonly outside: readonly ReportLine[];
  readonly waterMl: number;
}

const line = (e: DiaryEntry): ReportLine => ({
  kind: e.kind,
  foodName: e.foodName,
  actual: e.actual.quantity,
  ...(e.prescribed && outsidePlan(e.prescribed, e.actual.quantity) && { planned: e.prescribed }),
  nutrients: e.nutrients,
  estimate: e.estimate === true,
  ...(e.note && { note: e.note }),
});

/** One day of the report; `summary` is the day's summary over the same meals (summarizeDay). */
export function reportDay(input: {
  readonly summary: DaySummary;
  readonly meals: readonly Meal[];
  readonly entries: readonly DiaryEntry[];
  readonly waterMl: number;
  /** Items eaten with another meal that day: listed there (DL-113) */
  readonly moves?: readonly ItemMove[];
}): ReportDay {
  const live = input.entries.filter((e) => !e.deletedAt).sort((a, b) => a.loggedAt.localeCompare(b.loggedAt));
  const keys = new Set(input.meals.map((m) => m.key));
  const placement = placementOf(input.meals, input.moves ?? []);
  return {
    summary: input.summary,
    meals: input.meals.map((m, i) => ({
      name: m.name,
      state: input.summary.meals[i]?.state ?? 'notStarted',
      byPortion: m.byPortion === true,
      lines: live.filter((e) => e.plan && placedMealKey(e, placement) === m.key).map(line),
    })),
    outside: live.filter((e) => !e.plan || !keys.has(e.plan.mealKey)).map(line),
    waterMl: input.waterMl,
  };
}
