/**
 * Day, week and month summaries for History (DIA-1, DIA-3, DIA-4, CHK-7): what each day added up to, how its meals
 * went, and, for a period, averages over the days with something logged only (DIA-3), with how many days that was,
 * and on how many days each target was met. A day with nothing logged is "no data", never a day of zeros.
 */
import { sumNutrients, type NutrientTotal } from '../nutrition/nutrients';
import { hasTarget, targetProgress } from '../nutrition/progress';
import type { Meal, TargetNutrient, TargetSet } from '../plan/plan';
import type { DiaryDay } from '../shared/diaryDay';
import type { WorkoutValue } from '../workout/workout';
import { arrangeMeals, placementOf, type ItemMove } from './arrange';
import { countedEntries, dayMealState, type DiaryEntry, type MealState } from './diary';

/** The nutrients History shows, in order. */
export const SUMMARY_NUTRIENTS = [
  'energyKcal',
  'protein',
  'carbohydrate',
  'fat',
] as const satisfies readonly TargetNutrient[];
export type SummaryNutrient = (typeof SUMMARY_NUTRIENTS)[number];

export interface DaySummary {
  readonly day: DiaryDay;
  /** Something was logged (an entry, or a meal skipped on purpose) */
  readonly logged: boolean;
  readonly totals: Readonly<Record<SummaryNutrient, NutrientTotal>>;
  /** The state of each of the day's meals, in the plan's order (CHK-7) */
  readonly meals: readonly { readonly name: string; readonly state: MealState }[];
  /** The targets in force that day (DL-93) */
  readonly targets: TargetSet;
  /** The day's workout, A or B (WRK-2, DL-114), or null */
  readonly workout: WorkoutValue | null;
}

/** One day: its totals (a meal by portion left out, DL-96) and the state of its meals. */
export function summarizeDay(input: {
  readonly day: DiaryDay;
  readonly meals: readonly Meal[];
  readonly entries: readonly DiaryEntry[];
  readonly skippedMeals: readonly string[];
  /** The day is over (it is before today) */
  readonly ended: boolean;
  readonly targets: TargetSet;
  readonly workout?: WorkoutValue | null;
  /** Items eaten with another meal that day (DL-113) */
  readonly moves?: readonly ItemMove[];
}): DaySummary {
  const live = input.entries.filter((e) => !e.deletedAt);
  const all = sumNutrients(countedEntries(live, input.meals).map((e) => e.nutrients));
  const dayInfo = { ended: input.ended, hasEntries: live.length > 0 };
  const moves = input.moves ?? [];
  const placement = placementOf(input.meals, moves);
  return {
    day: input.day,
    logged: live.length > 0 || input.skippedMeals.length > 0,
    totals: Object.fromEntries(SUMMARY_NUTRIENTS.map((n) => [n, all[n]])) as Record<SummaryNutrient, NutrientTotal>,
    meals: arrangeMeals(input.meals, moves).map((a) => ({
      name: a.meal.name,
      state: dayMealState(a, live, input.skippedMeals.includes(a.meal.key), dayInfo, placement),
    })),
    targets: input.targets,
    workout: input.workout ?? null,
  };
}

export interface PeriodSummary {
  readonly days: number;
  /** Days with a workout (WRK-3, DL-108), and of them workout A and workout B (DL-114) */
  readonly workouts: number;
  readonly workoutsA: number;
  readonly workoutsB: number;
  /** Days with something logged: the averages are over these only (DIA-3) */
  readonly logged: number;
  /** Per day, over the logged days; `incomplete` when some of them had items with no values */
  readonly average: Readonly<Record<SummaryNutrient, NutrientTotal>>;
  /**
   * For each nutrient with a target on some logged day: on how many of those days the day was within it, and on
   * how many it could be told (a day with unknown values cannot)
   */
  readonly targets: Readonly<
    Partial<Record<SummaryNutrient, { readonly met: number; readonly known: number; readonly of: number }>>
  >;
  /** Meals by state over the logged days (DIA-4) */
  readonly meals: Readonly<Partial<Record<MealState, number>>>;
}

export function summarizePeriod(days: readonly DaySummary[]): PeriodSummary {
  const logged = days.filter((d) => d.logged);
  const average = Object.fromEntries(
    SUMMARY_NUTRIENTS.map((n) => {
      const sum = logged.reduce((a, d) => a + d.totals[n].value, 0);
      return [
        n,
        { value: logged.length > 0 ? sum / logged.length : 0, incomplete: logged.some((d) => d.totals[n].incomplete) },
      ];
    }),
  ) as Record<SummaryNutrient, NutrientTotal>;
  const targets: Partial<Record<SummaryNutrient, { met: number; known: number; of: number }>> = {};
  for (const n of SUMMARY_NUTRIENTS) {
    const withTarget = logged.filter((d) => hasTarget(d.targets[n]));
    if (withTarget.length === 0) continue;
    const known = withTarget.filter((d) => !d.totals[n].incomplete);
    const met = known.filter((d) => targetProgress(d.targets[n], d.totals[n].value)?.status === 'inRange').length;
    targets[n] = { met, known: known.length, of: withTarget.length };
  }
  const meals: Partial<Record<MealState, number>> = {};
  for (const d of logged) for (const m of d.meals) meals[m.state] = (meals[m.state] ?? 0) + 1;
  // Workouts count on every day of the period, logged food or not (WRK-3, DL-108).
  const workouts = days.filter((d) => d.workout).length;
  const workoutsA = days.filter((d) => d.workout === 'A').length;
  const workoutsB = days.filter((d) => d.workout === 'B').length;
  return { days: days.length, logged: logged.length, average, targets, meals, workouts, workoutsA, workoutsB };
}
