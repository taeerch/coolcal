/**
 * Water (HYD-1…HYD-3, DATA_MODEL §4.6): what was drunk on a diary day, one record per tap or typed amount.
 * The "−" next to the glass removes one glass (owner, 2026-12-14); a removed record is soft-deleted (CHK-10).
 */
import type { DiaryDay } from '../shared/diaryDay';
import type { Instant } from '../shared/instant';
import type { RecordMeta } from '../shared/record';

export interface WaterEntry extends RecordMeta {
  readonly diaryDay: DiaryDay;
  readonly at: Instant;
  readonly ml: number;
}

/** One drink: more than a large bottle is a typing mistake, not a drink. */
export const MAX_DRINK_ML = 3000;
/** A daily target above this is a typing mistake too. */
export const MAX_TARGET_ML = 10000;

export const validDrinkMl = (ml: number) => Number.isFinite(ml) && ml > 0 && ml <= MAX_DRINK_ML;
export const validTargetMl = (ml: number) => Number.isFinite(ml) && ml >= 100 && ml <= MAX_TARGET_ML;

/** The day's drinks that were not removed, in the order they were drunk. */
export function activeDrinks(entries: readonly WaterEntry[]): WaterEntry[] {
  return entries.filter((e) => !e.deletedAt).sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
}

export const totalMl = (entries: readonly WaterEntry[]) => activeDrinks(entries).reduce((sum, e) => sum + e.ml, 0);

/**
 * What "−" removes: the last glass of the usual size, so a typed bottle is not taken away by mistake; if there
 * is none, the last drink.
 */
export function drinkToRemove(entries: readonly WaterEntry[], glassMl: number): WaterEntry | undefined {
  const drinks = activeDrinks(entries);
  return drinks.findLast((e) => e.ml === glassMl) ?? drinks.at(-1);
}
