/**
 * Nutrient values and their arithmetic (NUT-1, NUT-2, NUT-4, NUT-6, NUT-11).
 * - `null` means unknown. It is never treated as 0.
 * - A total that includes an unknown value is marked incomplete and shown as "≥ X".
 * - Values keep full precision; rounding happens only for display.
 */
import { convertToBasis, type BasisUnit, type ConversionProblem } from '../units/convert';
import type { Unit } from '../units/quantity';
import { err, ok, type Result } from '../shared/result';

export const CORE_NUTRIENTS = ['energyKcal', 'protein', 'carbohydrate', 'fat', 'fiber'] as const;
export type CoreNutrientId = (typeof CORE_NUTRIENTS)[number];
/** Open for more nutrients later (sodium, sugars…) without a migration (NUT-2). */
export type NutrientId = CoreNutrientId | (string & {});

/** Per nutrient: a number, `null` (unknown) or absent (not recorded, also treated as unknown in totals). */
export type NutrientValues = { readonly [id: string]: number | null };

export interface NutrientTotal {
  readonly value: number;
  /** true when at least one contributing value was unknown, so the real total is ≥ value (NUT-6) */
  readonly incomplete: boolean;
}
/** The core five are always present; any extra nutrient that appeared in an entry is present too. */
export type NutrientTotals = Readonly<Record<CoreNutrientId, NutrientTotal>> & { readonly [id: string]: NutrientTotal };

/** The part of a nutrition profile needed for scaling (DATA_MODEL §4.2). */
export interface ScalableProfile {
  readonly basis: { readonly quantity: number; readonly unit: BasisUnit };
  readonly nutrients: NutrientValues;
  readonly densityGPerMl?: number;
}

/** value_per_basis × amount / basis_quantity, for every nutrient; unknown stays unknown (NUT-4, NUT-6). */
export function scaleNutrients(perBasis: NutrientValues, basisQuantity: number, amount: number): NutrientValues {
  if (!Number.isFinite(basisQuantity) || basisQuantity <= 0) {
    throw new RangeError(`basis quantity must be > 0, got ${basisQuantity}`);
  }
  if (!Number.isFinite(amount) || amount < 0) throw new RangeError(`amount must be ≥ 0, got ${amount}`);
  const factor = amount / basisQuantity;
  const out: Record<string, number | null> = {};
  for (const [id, v] of Object.entries(perBasis)) out[id] = v === null ? null : v * factor;
  return out;
}

/**
 * Nutrients for `value` × `unit` of a food, e.g. 2 tablespoons of a profile given per 100 g.
 * Fails with a reason when the unit cannot be converted without guessing (US-6).
 */
export function nutrientsForAmount(
  profile: ScalableProfile,
  value: number,
  unit: Unit,
): Result<NutrientValues, ConversionProblem> {
  const converted = convertToBasis(value, unit, profile.basis.unit, profile.densityGPerMl);
  if (!converted.ok) return converted;
  if (!Number.isFinite(profile.basis.quantity) || profile.basis.quantity <= 0) return err({ kind: 'invalidValue' });
  return ok(scaleNutrients(profile.nutrients, profile.basis.quantity, converted.value));
}

/**
 * Sums entries for a meal, a day or a period. The five core nutrients are always present in the result.
 * A nutrient that is unknown (null or absent) in any entry makes that total incomplete.
 */
export function sumNutrients(entries: readonly NutrientValues[]): NutrientTotals {
  const ids = new Set<string>(CORE_NUTRIENTS);
  for (const e of entries) for (const id of Object.keys(e)) ids.add(id);
  const totals: Record<string, NutrientTotal> = {};
  for (const id of ids) {
    let value = 0;
    let incomplete = false;
    for (const e of entries) {
      const v = e[id];
      if (v === null || v === undefined) incomplete = true;
      else value += v;
    }
    totals[id] = { value, incomplete };
  }
  return totals as NutrientTotals;
}

/** Display rounding (NUT-11): energy to whole kcal, everything else to 0.1 g. */
export function roundNutrient(id: NutrientId, value: number): number {
  if (id === 'energyKcal') return Math.round(value);
  return Math.round(value * 10) / 10;
}
