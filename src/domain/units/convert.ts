/**
 * Converting an amount to the unit a nutrition profile is based on (NUT-4).
 * Rule: no silent conversion. g ↔ ml needs an explicit density; pieces and household units need explicit grams.
 * When the information is missing, the caller gets a reason and asks the user, instead of guessing.
 */
import { err, ok, type Result } from '../shared/result';
import type { Unit } from './quantity';

export type BasisUnit = 'g' | 'ml';

export type ConversionProblem =
  | { readonly kind: 'needsDensity'; readonly from: BasisUnit; readonly to: BasisUnit }
  | { readonly kind: 'needsGramWeight'; readonly unitLabel: string }
  | { readonly kind: 'invalidValue' };

const isPositive = (n: number | undefined): n is number => n !== undefined && Number.isFinite(n) && n > 0;

/**
 * @param value how many `unit`s (≥ 0)
 * @param densityGPerMl grams per millilitre, only if known for this food
 * @returns the same amount expressed in `basis` (grams or millilitres)
 */
export function convertToBasis(
  value: number,
  unit: Unit,
  basis: BasisUnit,
  densityGPerMl?: number,
): Result<number, ConversionProblem> {
  if (!Number.isFinite(value) || value < 0) return err({ kind: 'invalidValue' });

  let amount: number;
  let from: BasisUnit;
  switch (unit.kind) {
    case 'g':
    case 'ml':
      amount = value;
      from = unit.kind;
      break;
    case 'piece':
      if (!isPositive(unit.gramsPerPiece)) return err({ kind: 'needsGramWeight', unitLabel: unit.label });
      amount = value * unit.gramsPerPiece;
      from = 'g';
      break;
    case 'household':
      if (!isPositive(unit.grams)) return err({ kind: 'needsGramWeight', unitLabel: unit.label });
      amount = value * unit.grams;
      from = 'g';
      break;
  }

  if (from === basis) return ok(amount);
  if (!isPositive(densityGPerMl)) return err({ kind: 'needsDensity', from, to: basis });
  return ok(from === 'g' ? amount / densityGPerMl : amount * densityGPerMl);
}

/**
 * Grams to show in parentheses next to the written unit, e.g. "2 slices (60 g)" (CHK-8, DL-51).
 * `null` when the weight is not known. This never replaces the unit the plan wrote.
 */
export function knownGrams(value: number, unit: Unit): number | null {
  if (!Number.isFinite(value) || value < 0) return null;
  switch (unit.kind) {
    case 'g':
      return value;
    case 'ml':
      return null; // millilitres are shown as they are
    case 'piece':
      return isPositive(unit.gramsPerPiece) ? value * unit.gramsPerPiece : null;
    case 'household':
      return isPositive(unit.grams) ? value * unit.grams : null;
  }
}
