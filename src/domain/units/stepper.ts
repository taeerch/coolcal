/**
 * − / + buttons on checklist rows (CHK-2, CHK-15, DL-52, DL-54).
 * Amounts stay in the plan's own unit: "3 slices" steps to "4 slices", "180 g" steps to "190 g".
 */
import { amountBounds, type Amount, type Quantity, type Unit } from './quantity';

/** The number logged by one tap: exact → that number; range and "at least" → the lower; "up to" → the upper. */
export function defaultLoggedValue(amount: Amount): number {
  switch (amount.kind) {
    case 'exact':
      return amount.value;
    case 'range':
      return amount.min;
    case 'atLeast':
      return amount.min;
    case 'upTo':
      return amount.max;
  }
}

/** Ranges and bounds show − / + instead of a checkbox; exact amounts keep the checkbox (with − / + beside it). */
export function replacesCheckbox(quantity: Quantity): boolean {
  return quantity.kind === 'amount' && quantity.amount.kind !== 'exact';
}

/** Whether the row has − / + at all: only when there is a number to change. */
export function hasStepper(quantity: Quantity): boolean {
  return quantity.kind === 'amount';
}

/** One step: 10 g or 10 ml; 1 piece or household unit. */
export function stepSize(unit: Unit): number {
  return unit.kind === 'g' || unit.kind === 'ml' ? 10 : 1;
}

// Steps are decimal (10, 1); rounding keeps 0.1 + 0.2-style float noise out of stored amounts.
const tidy = (n: number) => Math.round(n * 1000) / 1000;

/**
 * The amount after pressing + or −.
 * @param current the logged amount, or `null` when nothing is logged yet
 * @returns the new amount; `null` means "remove the entry" (reached 0)
 */
export function step(
  current: number | null,
  direction: 1 | -1,
  quantity: Quantity & { kind: 'amount' },
): number | null {
  const size = stepSize(quantity.unit);
  if (current === null) {
    // First press on an unlogged row.
    if (replacesCheckbox(quantity)) {
      return direction === 1 ? defaultLoggedValue(quantity.amount) : null;
    }
    const next = tidy(defaultLoggedValue(quantity.amount) + direction * size);
    return next > 0 ? next : null;
  }
  const next = tidy(current + direction * size);
  return next > 0 ? next : null;
}

export type PlanComparison =
  | { readonly status: 'asPlanned' }
  | { readonly status: 'below'; readonly by: number }
  | { readonly status: 'above'; readonly by: number };

/** How a logged amount compares with what the plan allows, for the "10 g above the plan" note (CHK-8). */
export function compareWithPlan(logged: number, amount: Amount): PlanComparison {
  const { min, max } = amountBounds(amount);
  if (logged < min) return { status: 'below', by: tidy(min - logged) };
  if (max !== null && logged > max) return { status: 'above', by: tidy(logged - max) };
  return { status: 'asPlanned' };
}
