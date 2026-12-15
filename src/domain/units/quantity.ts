/**
 * Quantities as the plan writes them (PLN-12, DATA_MODEL §3).
 * Principle: store what was written, never a guess. "At least 2" stays "at least 2"; "a portion" stays unquantified.
 */

export type Amount =
  | { readonly kind: 'exact'; readonly value: number }
  | { readonly kind: 'range'; readonly min: number; readonly max: number } // "2–3"
  | { readonly kind: 'atLeast'; readonly min: number } // "at least 2"
  | { readonly kind: 'upTo'; readonly max: number }; // "up to 2"

export type HouseholdUnitId = 'tbsp' | 'tsp' | 'cup' | 'halfCup' | (string & {});

export type Unit =
  | { readonly kind: 'g' }
  | { readonly kind: 'ml' }
  | { readonly kind: 'piece'; readonly label: string; readonly gramsPerPiece?: number } // "2 slices", "2 eggs"
  | { readonly kind: 'household'; readonly id: HouseholdUnitId; readonly label: string; readonly grams?: number };

export type Quantity =
  | { readonly kind: 'amount'; readonly amount: Amount; readonly unit: Unit }
  | { readonly kind: 'unlimited' } // "as much as you like"
  | { readonly kind: 'unquantified'; readonly text?: string }; // "a portion of fish"

export type QuantityProblem =
  | 'notPositive' // amounts must be > 0
  | 'notFinite'
  | 'minAboveMax'
  | 'emptyLabel' // pieces and household units need a label to show
  | 'badConversionWeight'; // gramsPerPiece / grams, when given, must be > 0

const positiveFinite = (n: number): QuantityProblem | null =>
  !Number.isFinite(n) ? 'notFinite' : n <= 0 ? 'notPositive' : null;

export function amountProblems(amount: Amount): QuantityProblem[] {
  const values =
    amount.kind === 'exact'
      ? [amount.value]
      : amount.kind === 'range'
        ? [amount.min, amount.max]
        : amount.kind === 'atLeast'
          ? [amount.min]
          : [amount.max];
  const problems = values.map(positiveFinite).filter((p): p is QuantityProblem => p !== null);
  if (amount.kind === 'range' && problems.length === 0 && amount.min > amount.max) problems.push('minAboveMax');
  return [...new Set(problems)];
}

export function unitProblems(unit: Unit): QuantityProblem[] {
  const problems: QuantityProblem[] = [];
  if ((unit.kind === 'piece' || unit.kind === 'household') && unit.label.trim() === '') problems.push('emptyLabel');
  const weight = unit.kind === 'piece' ? unit.gramsPerPiece : unit.kind === 'household' ? unit.grams : undefined;
  if (weight !== undefined && positiveFinite(weight) !== null) problems.push('badConversionWeight');
  return problems;
}

/** All problems with a quantity; an empty list means it is valid (checked when a plan draft is finalised). */
export function quantityProblems(quantity: Quantity): QuantityProblem[] {
  if (quantity.kind !== 'amount') return [];
  return [...amountProblems(quantity.amount), ...unitProblems(quantity.unit)];
}

/** The lowest and highest number an amount allows; `null` = no upper limit. "Up to 2" starts at 0. */
export function amountBounds(amount: Amount): { readonly min: number; readonly max: number | null } {
  switch (amount.kind) {
    case 'exact':
      return { min: amount.value, max: amount.value };
    case 'range':
      return { min: amount.min, max: amount.max };
    case 'atLeast':
      return { min: amount.min, max: null };
    case 'upTo':
      return { min: 0, max: amount.max };
  }
}
