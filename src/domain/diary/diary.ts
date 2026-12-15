/**
 * The food diary (CHK-1…CHK-15, DATA_MODEL §4.5): what was eaten on a diary day.
 * An entry is a snapshot (food name, prescribed and actual amount, nutrients) that never changes when the
 * plan or the catalogue changes later (NFR-6). Entries point at the plan by keys, which stay the same in an
 * edited copy of the plan (DL-31), so a checkmark survives a plan edit.
 * Meal states are derived, never stored (CHK-7); only an explicit skip is stored.
 */
import type { NutrientValues } from '../nutrition/nutrients';
import type { Component, Meal } from '../plan/plan';
import type { DiaryDay } from '../shared/diaryDay';
import type { Id } from '../shared/id';
import type { Instant } from '../shared/instant';
import type { RecordMeta } from '../shared/record';
import { amountBounds, type Quantity } from '../units/quantity';
import { defaultLoggedValue } from '../units/stepper';

/** The meal an entry belongs to. */
export interface MealRef {
  readonly versionId: Id;
  readonly templateKey: string;
  readonly mealKey: string;
}

/** The item of a meal a substitution stands in for (CHK-4). */
export interface ComponentRef extends MealRef {
  readonly componentKey: string;
}

/** The planned option and part an entry logs. */
export interface PlanRef extends ComponentRef {
  readonly optionKey: string;
  /** A composite option logs one entry per part (PLN-14) */
  readonly partIndex: number;
}

export type EntryKind = 'planned' | 'substitution' | 'unplanned' | 'eatenOut';

export interface DiaryEntry extends RecordMeta {
  readonly diaryDay: DiaryDay;
  readonly loggedAt: Instant;
  /** The local clock offset when logged, for showing the time (US-13) */
  readonly tzOffsetMin: number;
  readonly kind: EntryKind;
  /**
   * A PlanRef for 'planned'; a ComponentRef for 'substitution'; a MealRef for 'eatenOut' and a food added to a
   * meal; none for a food eaten outside meals (CHK-5, DL-90)
   */
  readonly plan?: PlanRef | ComponentRef | MealRef;
  readonly foodId?: Id;
  readonly profileId?: Id;
  /** Nutrients typed in by the user for an eaten-out meal (CHK-14) */
  readonly estimate?: true;
  /** Snapshot of the food's name as shown when logged */
  readonly foodName: string;
  /** Snapshot of the plan's amount (CHK-8) */
  readonly prescribed?: Quantity;
  readonly actual: { readonly quantity: Quantity; readonly grams?: number; readonly ml?: number };
  readonly fraction?: number;
  /** For the amount eaten; an absent or null nutrient is unknown, never 0 (NUT-6) */
  readonly nutrients: NutrientValues;
  readonly note?: string;
}

/** Only an explicit skip is stored (CHK-6, CHK-7). */
export interface MealStatus extends RecordMeta {
  readonly diaryDay: DiaryDay;
  readonly planVersionId: Id;
  readonly mealKey: string;
  readonly status: 'skipped';
}

export type MealState =
  | 'notStarted'
  | 'partial'
  | 'complete'
  | 'skipped'
  | 'eatenOut'
  /** A non-optional meal left unmarked after the day ended, in a day with something logged: counts as 0 */
  | 'skippedAuto'
  /** An optional meal left unmarked (PLN-11) */
  | 'notNeeded';

const live = <T extends { readonly deletedAt?: Instant }>(records: readonly T[]): T[] =>
  records.filter((r) => !r.deletedAt);

type AnyRef = PlanRef | ComponentRef | MealRef | undefined;
const isPlanRef = (ref: AnyRef): ref is PlanRef => ref !== undefined && 'optionKey' in ref;
const isComponentRef = (ref: AnyRef): ref is ComponentRef => ref !== undefined && 'componentKey' in ref;

/** One tap logs the plan's amount; a range or a bound becomes its default number (CHK-2, DL-52). */
export function loggedQuantity(prescribed: Quantity): Quantity {
  if (prescribed.kind !== 'amount') return prescribed;
  return {
    kind: 'amount',
    amount: { kind: 'exact', value: defaultLoggedValue(prescribed.amount) },
    unit: prescribed.unit,
  };
}

/** The number that − / + change: the logged exact amount, or null when nothing is logged (CHK-15). */
export function loggedValue(entry: DiaryEntry | undefined): number | null {
  const q = entry?.actual.quantity;
  return q?.kind === 'amount' && q.amount.kind === 'exact' ? q.amount.value : null;
}

/**
 * Whether a logged amount is outside what the plan allows (owner, DL-76): 150 g where the plan says 100 g,
 * or 5 spoons where it says 3–4. Inside a range or a bound is not a change.
 */
export function outsidePlan(prescribed: Quantity | undefined, actual: Quantity): boolean {
  if (prescribed?.kind !== 'amount' || actual.kind !== 'amount' || actual.amount.kind !== 'exact') return false;
  const { min, max } = amountBounds(prescribed.amount);
  const value = actual.amount.value;
  return value < min || (max !== null && value > max);
}

/** The live entries that log one option, in part order. */
export function optionEntries(entries: readonly DiaryEntry[], componentKey: string, optionKey: string): DiaryEntry[] {
  return live(entries)
    .filter((e) => isPlanRef(e.plan) && e.plan.componentKey === componentKey && e.plan.optionKey === optionKey)
    .sort((a, b) => (isPlanRef(a.plan) ? a.plan.partIndex : 0) - (isPlanRef(b.plan) ? b.plan.partIndex : 0));
}

/** The live entries of a meal: planned items and an "eaten out" entry. */
export function mealEntries(entries: readonly DiaryEntry[], mealKey: string): DiaryEntry[] {
  return live(entries).filter((e) => e.plan?.mealKey === mealKey);
}

/** An item is done when one of its options is logged, or something was eaten instead (CHK-4). */
const componentDone = (entries: readonly DiaryEntry[], component: Component) =>
  entries.some((e) => isComponentRef(e.plan) && e.plan.componentKey === component.key);

/**
 * A meal's state (CHK-7). `dayEnded`: the diary day is over; `dayHasEntries`: anything was logged that day.
 * A day with nothing logged is "no data", not a day of skipped meals, so its meals stay "not started".
 */
export function mealState(
  meal: Meal,
  entries: readonly DiaryEntry[],
  skipped: boolean,
  day: { readonly ended: boolean; readonly hasEntries: boolean },
): MealState {
  const mine = mealEntries(entries, meal.key);
  if (mine.some((e) => e.kind === 'eatenOut')) return 'eatenOut';
  if (skipped) return 'skipped';
  const done = meal.components.filter((c) => componentDone(mine, c)).length;
  if (done > 0) return done >= meal.components.length ? 'complete' : 'partial';
  if (!day.ended) return 'notStarted';
  if (meal.optional) return 'notNeeded';
  return day.hasEntries ? 'skippedAuto' : 'notStarted';
}

/** How many options of an item the plan allows on one day: chooseOne 1, chooseN n, free all. */
const allowed = (component: Component) =>
  component.selection.kind === 'chooseOne'
    ? 1
    : component.selection.kind === 'chooseN'
      ? component.selection.n
      : component.options.length;

/**
 * Which logged options of an item are within the plan and which are on top of it (owner, DL-81). Once the
 * plan's portion is logged (one option of a "choose one"), another option is an extra, not a swap: the first
 * logged options count, by time. `full`: no more options fit, so the others are shown as done.
 */
export function componentUse(
  component: Component,
  entries: readonly DiaryEntry[],
): { readonly full: boolean; readonly extra: ReadonlySet<string> } {
  const first = new Map<string, string>();
  for (const e of live(entries))
    if (isPlanRef(e.plan) && e.plan.componentKey === component.key) {
      const seen = first.get(e.plan.optionKey);
      if (seen === undefined || e.loggedAt < seen) first.set(e.plan.optionKey, e.loggedAt);
    }
  const order = [...first].sort((a, b) => a[1].localeCompare(b[1])).map(([key]) => key);
  const n = allowed(component);
  // Something eaten instead counts as the portion: the options are greyed, still open for an extra (DL-90).
  const swapped = live(entries).some(
    (e) => e.kind === 'substitution' && isComponentRef(e.plan) && e.plan.componentKey === component.key,
  );
  return { full: swapped || order.length >= n, extra: new Set(swapped ? order : order.slice(n)) };
}

/** Foods eaten instead of an item (CHK-4), oldest first. */
export function substitutions(entries: readonly DiaryEntry[], mealKey: string, componentKey: string): DiaryEntry[] {
  return live(entries).filter(
    (e) =>
      e.kind === 'substitution' &&
      isComponentRef(e.plan) &&
      e.plan.mealKey === mealKey &&
      e.plan.componentKey === componentKey,
  );
}

/** Foods added to a meal beyond its items (CHK-5). */
export function additions(entries: readonly DiaryEntry[], mealKey: string): DiaryEntry[] {
  return live(entries).filter((e) => e.kind === 'unplanned' && e.plan?.mealKey === mealKey);
}

/** Foods eaten outside meals: snacks (CHK-5). */
export function snacks(entries: readonly DiaryEntry[]): DiaryEntry[] {
  return live(entries).filter((e) => e.kind === 'unplanned' && !e.plan);
}

/** Live entries of the day that no meal of the given plan template accounts for (e.g. the plan changed). */
export function otherEntries(entries: readonly DiaryEntry[], meals: readonly Meal[]): DiaryEntry[] {
  const keys = new Set(
    meals.flatMap((m) => m.components.flatMap((c) => c.options.map((o) => `${m.key}/${c.key}/${o.key}`))),
  );
  const mealKeys = new Set(meals.map((m) => m.key));
  const componentKeys = new Set(meals.flatMap((m) => m.components.map((c) => `${m.key}/${c.key}`)));
  return live(entries).filter((e) => {
    if (e.kind === 'unplanned') return e.plan !== undefined && !mealKeys.has(e.plan.mealKey); // snacks: own list
    if (e.kind === 'eatenOut') return !e.plan || !mealKeys.has(e.plan.mealKey);
    if (e.kind === 'substitution')
      return !isComponentRef(e.plan) || !componentKeys.has(`${e.plan.mealKey}/${e.plan.componentKey}`);
    return !isPlanRef(e.plan) || !keys.has(`${e.plan.mealKey}/${e.plan.componentKey}/${e.plan.optionKey}`);
  });
}

/**
 * The option logged last for each item, by "mealKey/componentKey", for the item's picker on Today (owner, DL-91):
 * the latest live planned entry by day, then by time.
 */
export function lastChoices(entries: readonly DiaryEntry[]): ReadonlyMap<string, string> {
  const latest = new Map<string, { at: string; optionKey: string }>();
  for (const e of live(entries)) {
    if (e.kind !== 'planned' || !isPlanRef(e.plan)) continue;
    const key = `${e.plan.mealKey}/${e.plan.componentKey}`;
    const at = `${e.diaryDay}|${e.loggedAt}`;
    const seen = latest.get(key);
    if (!seen || at > seen.at) latest.set(key, { at, optionKey: e.plan.optionKey });
  }
  return new Map([...latest].map(([key, v]) => [key, v.optionKey]));
}
