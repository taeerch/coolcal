/**
 * Coffee (COF-1, COF-2, COF-4, DL-111): types of coffee the user sets up (a name, the cup's size and what goes in it,
 * such as milk or sugar, each a food with an amount), and cups logged with one tap. A cup's additions become one
 * linked diary entry for their nutrients, outside meals, so nothing is counted twice; black coffee has none.
 */
import type { NutrientValues } from '../nutrition/nutrients';
import type { DiaryDay } from '../shared/diaryDay';
import type { Id } from '../shared/id';
import type { Instant } from '../shared/instant';
import type { RecordMeta } from '../shared/record';
import { quantityProblems, type Quantity } from '../units/quantity';

/** Something put in the coffee: a food and how much (milk 100 ml, sugar 1 teaspoon) */
export interface CoffeeAddition {
  readonly foodId: Id;
  readonly quantity: Quantity;
}

export interface CoffeeType {
  readonly id: string;
  readonly name: string;
  /** The cup, in ml: for water when coffee counts as drinking (COF-4) */
  readonly sizeMl: number;
  readonly additions: readonly CoffeeAddition[];
}

/** A cup drunk: a snapshot of its type, so later changes to the type do not change it (NFR-6). */
export interface CoffeeEntry extends RecordMeta {
  readonly diaryDay: DiaryDay;
  readonly at: Instant;
  readonly typeId: string;
  readonly name: string;
  readonly sizeMl: number;
  readonly additions: readonly CoffeeAddition[];
  /** The diary entry with the additions' nutrients (COF-2); none for a cup with nothing added */
  readonly diaryEntryId?: Id;
}

export const MAX_COFFEE_TYPES = 12;
export const MAX_ADDITIONS = 5;
export const MAX_NAME = 60;
export const SIZE_ML = { min: 10, max: 1000 } as const;

/** Two simple types to start with, in the user's language; she adds her own (with milk, sugar …). */
export function defaultCoffeeTypes(locale: 'he' | 'en'): CoffeeType[] {
  const names = locale === 'he' ? ['קפה שחור', 'אספרסו'] : ['Black coffee', 'Espresso'];
  return [
    { id: 'black', name: names[0] ?? '', sizeMl: 200, additions: [] },
    { id: 'espresso', name: names[1] ?? '', sizeMl: 30, additions: [] },
  ];
}

export type CoffeeTypeProblem = 'name' | 'size' | 'additions' | 'amount' | 'tooMany' | 'duplicate';

/** What is wrong with a list of types, if anything. */
export function coffeeTypesProblem(types: readonly CoffeeType[]): CoffeeTypeProblem | null {
  if (types.length > MAX_COFFEE_TYPES) return 'tooMany';
  if (new Set(types.map((t) => t.id)).size !== types.length) return 'duplicate';
  for (const t of types) {
    const name = t.name.trim();
    if (name === '' || name.length > MAX_NAME) return 'name';
    if (!Number.isFinite(t.sizeMl) || t.sizeMl < SIZE_ML.min || t.sizeMl > SIZE_ML.max) return 'size';
    if (t.additions.length > MAX_ADDITIONS) return 'additions';
    if (t.additions.some((a) => a.quantity.kind !== 'amount' || quantityProblems(a.quantity).length > 0))
      return 'amount';
  }
  return null;
}

/**
 * The nutrients of a cup's additions: the sum of each addition's, or unknown (empty) when one of them cannot be
 * worked out, since a part of the sum would be missing (NUT-6). `of` gives an addition's nutrients, or null.
 */
export function additionsNutrients<A>(additions: readonly A[], of: (a: A) => NutrientValues | null): NutrientValues {
  const parts: NutrientValues[] = [];
  for (const a of additions) {
    const n = of(a);
    if (!n) return {};
    parts.push(n);
  }
  const keys = new Set(parts.flatMap((p) => Object.keys(p)));
  const sum: Record<string, number | null> = {};
  for (const k of keys) {
    // A nutrient is known only if every addition knows it.
    const values = parts.map((p) => p[k]);
    sum[k] = values.every((v): v is number => typeof v === 'number') ? values.reduce((a, v) => a + v, 0) : null;
  }
  return sum;
}
