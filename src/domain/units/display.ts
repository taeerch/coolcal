/**
 * Display units (PRO-4). Everything is stored in canonical units (kg, cm, g, ml);
 * the user's preference changes only what is shown and typed.
 */

export type UnitSystem = 'metric' | 'imperial';
export type DisplayQuantity = 'bodyMass' | 'length';

const KG_PER_LB = 0.45359237; // exact, by definition
const CM_PER_IN = 2.54; // exact, by definition

/** Canonical value (kg or cm) → the number to show in the chosen system (kg/lb, cm/in). */
export function toDisplayUnit(canonical: number, quantity: DisplayQuantity, system: UnitSystem): number {
  if (system === 'metric') return canonical;
  return quantity === 'bodyMass' ? canonical / KG_PER_LB : canonical / CM_PER_IN;
}

/** A number the user typed in the chosen system → canonical value (kg or cm) for storage. */
export function fromDisplayUnit(shown: number, quantity: DisplayQuantity, system: UnitSystem): number {
  if (system === 'metric') return shown;
  return quantity === 'bodyMass' ? shown * KG_PER_LB : shown * CM_PER_IN;
}

export function displayUnitSymbol(quantity: DisplayQuantity, system: UnitSystem): 'kg' | 'lb' | 'cm' | 'in' {
  if (quantity === 'bodyMass') return system === 'metric' ? 'kg' : 'lb';
  return system === 'metric' ? 'cm' : 'in';
}
