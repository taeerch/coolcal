/**
 * The food catalogue (NUT-1…NUT-10, DATA_MODEL §4.2). First slice: foods typed in from a product label
 * (NUT-7, owner DL-82): values per 100 g or 100 ml, and the size of the product's own units ("bottle = 250 ml").
 * A profile never changes; an edit is a new version (NUT-10), so diary snapshots keep the values they had.
 */
import { sumNutrients, scaleNutrients, type NutrientValues } from '../nutrition/nutrients';
import type { Constraint, OptionPart, PlanOption } from '../plan/plan';
import type { Id } from '../shared/id';
import type { Instant } from '../shared/instant';
import type { RecordMeta } from '../shared/record';
import { err, ok, type Result } from '../shared/result';
import { convertToBasis, type BasisUnit } from '../units/convert';
import type { Quantity, Unit } from '../units/quantity';
import { defaultLoggedValue } from '../units/stepper';

export interface Food extends RecordMeta {
  readonly names: { readonly he?: string; readonly en?: string };
  readonly kind: 'generic' | 'branded' | 'custom';
  readonly origin: {
    readonly source: 'tzameret' | 'usda' | 'label' | 'user';
    readonly sourceId?: string;
    /** The edition of the reference dataset the food was copied from (DL-28) */
    readonly datasetVersion?: string;
  };
  readonly currentProfileId: Id;
  /** Lower-case words of the names, for search */
  readonly searchTokens: readonly string[];
}

/** One of the product's own units, in the profile's basis unit: "bottle" = 250 (ml). */
export interface Serving {
  readonly label: string;
  readonly amount: number;
}

export interface NutritionProfile extends RecordMeta {
  readonly foodId: Id;
  /** 1, 2, 3 … within the food */
  readonly version: number;
  readonly basis: { readonly quantity: number; readonly unit: BasisUnit };
  readonly state: 'raw' | 'cooked' | 'dry' | 'prepared' | 'asSold';
  readonly ediblePortion: boolean;
  readonly nutrients: NutrientValues;
  readonly densityGPerMl?: number;
  readonly servings: readonly Serving[];
  readonly capturedAt: Instant;
}

/** What the label form gives: per 100 g or 100 ml; a value left empty is unknown, never 0 (NUT-6). */
export interface LabelInput {
  readonly name: string;
  readonly basisUnit: BasisUnit;
  readonly energyKcal: number;
  readonly protein: number | null;
  readonly carbohydrate: number | null;
  readonly fat: number | null;
  readonly servings: readonly Serving[];
}

export type LabelProblem = 'name' | 'energyKcal' | 'protein' | 'carbohydrate' | 'fat' | 'serving';

export function labelProblems(input: LabelInput): LabelProblem[] {
  const problems: LabelProblem[] = [];
  const valid = (v: number | null) => v === null || (Number.isFinite(v) && v >= 0 && v <= 1000);
  if (!input.name.trim()) problems.push('name');
  if (!(Number.isFinite(input.energyKcal) && input.energyKcal >= 0 && input.energyKcal <= 1000))
    problems.push('energyKcal');
  for (const k of ['protein', 'carbohydrate', 'fat'] as const) if (!valid(input[k])) problems.push(k);
  if (input.servings.some((s) => !s.label.trim() || !(Number.isFinite(s.amount) && s.amount > 0 && s.amount <= 5000)))
    problems.push('serving');
  return problems;
}

export const tokensOf = (name: string) => [
  ...new Set(
    name
      .toLowerCase()
      .split(/[^\p{L}\p{N}%]+/u)
      .filter((w) => w !== ''),
  ),
];

export const foodName = (food: Pick<Food, 'names'>) => food.names.he ?? food.names.en ?? '';

/** The nutrient values a label input stands for, per its basis. */
export function labelNutrients(input: LabelInput): NutrientValues {
  return { energyKcal: input.energyKcal, protein: input.protein, carbohydrate: input.carbohydrate, fat: input.fat };
}

/** The form's values back from a profile, to edit them. */
export function labelInputOf(food: Food, profile: NutritionProfile): LabelInput {
  const per100 = scaleNutrients(profile.nutrients, profile.basis.quantity, 100);
  const value = (k: string) => (typeof per100[k] === 'number' ? per100[k] : null);
  return {
    name: foodName(food),
    basisUnit: profile.basis.unit,
    energyKcal: value('energyKcal') ?? 0,
    protein: value('protein'),
    carbohydrate: value('carbohydrate'),
    fat: value('fat'),
    servings: profile.servings,
  };
}

// ---- Amounts → nutrients (NUT-4) ----

const PLURALS: readonly [string, string][] = [
  ['ים', ''],
  ['ות', 'ה'],
  ['ות', 'ת'],
  ['ות', ''],
];
/** "בקבוקים" and "בקבוק", "כפות" and "כף": the same unit word. */
export function sameUnitWord(a: string, b: string): boolean {
  const x = a.trim();
  const y = b.trim();
  if (x === y) return true;
  const singulars = (w: string) => [
    w,
    ...PLURALS.filter(([p]) => w.endsWith(p)).map(([p, s]) => w.slice(0, -p.length) + s),
  ];
  return (
    singulars(x).some((s) => singulars(y).includes(s)) || (x === 'כפות' && y === 'כף') || (x === 'כף' && y === 'כפות')
  );
}

const GENERIC_UNIT = /^(יחידה|יחידות|מנה|מנות)?$/;

/**
 * The serving a written unit means: the same word; else a size of it ("פרוסה" → "פרוסה בינונית", or the only
 * size there is; DL-88), shown to the user as the serving used; else, for a product with one serving, a
 * generic "unit".
 */
export function servingFor(profile: Pick<NutritionProfile, 'servings'>, unit: Unit): Serving | undefined {
  if (unit.kind !== 'piece' && unit.kind !== 'household') return undefined;
  const word = unit.label.trim();
  const same = profile.servings.find((s) => sameUnitWord(s.label, word));
  if (same) return same;
  const sizes = word.includes(' ')
    ? []
    : profile.servings.filter((s) => {
        const [first = '', ...rest] = s.label.split(' ');
        return rest.length > 0 && sameUnitWord(first, word);
      });
  const size = sizes.find((s) => /בינוני/.test(s.label)) ?? (sizes.length === 1 ? sizes[0] : undefined);
  if (size) return size;
  return profile.servings.length === 1 && GENERIC_UNIT.test(word) ? profile.servings[0] : undefined;
}

export type AmountProblem = 'noAmount' | 'unknownUnit' | 'needsDensity';

/** `value` × `unit` in the profile's basis unit (g or ml); never a guess. */
export function amountInBasis(profile: NutritionProfile, value: number, unit: Unit): Result<number, AmountProblem> {
  const serving = servingFor(profile, unit);
  if (serving) return ok(value * serving.amount);
  const converted = convertToBasis(value, unit, profile.basis.unit, profile.densityGPerMl);
  if (converted.ok) return converted;
  return err(converted.error.kind === 'needsDensity' ? 'needsDensity' : 'unknownUnit');
}

/** Nutrients for one amount of a food, or why they cannot be known. */
export function nutrientsOf(profile: NutritionProfile, quantity: Quantity): Result<NutrientValues, AmountProblem> {
  if (quantity.kind !== 'amount') return err('noAmount');
  const value = defaultLoggedValue(quantity.amount); // a range counts at its lower number, as when logged
  const basis = amountInBasis(profile, value, quantity.unit);
  if (!basis.ok) return basis;
  return ok(scaleNutrients(profile.nutrients, profile.basis.quantity, basis.value));
}

/** Profiles by food id: the current profile of each linked food. */
export type ProfilesByFood = ReadonlyMap<Id, NutritionProfile>;

/**
 * Nutrients of one portion of an option, the sum of its parts (PLN-14). `complete`: every part has a food and an
 * amount that converts; otherwise the sums are "at least" (NUT-6).
 */
export function optionNutrients(
  parts: readonly OptionPart[],
  profiles: ProfilesByFood,
): { readonly kcal: number; readonly protein: number; readonly complete: boolean; readonly linked: boolean } {
  const values: NutrientValues[] = [];
  let complete = true;
  let linked = false;
  for (const part of parts) {
    const profile = part.foodId ? profiles.get(part.foodId) : undefined;
    if (profile) linked = true;
    const n = profile ? nutrientsOf(profile, part.quantity) : null;
    if (n?.ok) values.push(n.value);
    else complete = false;
  }
  const totals = sumNutrients(values);
  return {
    kcal: totals.energyKcal.value,
    protein: totals.protein.value,
    complete: complete && !totals.energyKcal.incomplete,
    linked,
  };
}

export type ConstraintCheck = 'ok' | 'over' | 'under' | 'unknown';

/** Whether one portion keeps a limit of the plan ("up to N kcal", "at least N g protein"). */
export function checkConstraint(
  constraint: Constraint,
  portion: { readonly kcal: number; readonly protein: number; readonly complete: boolean },
): ConstraintCheck | null {
  if (constraint.kind === 'maxKcalPerItem') {
    if (portion.kcal > constraint.kcal) return 'over'; // over even if some part is unknown
    return portion.complete ? 'ok' : 'unknown';
  }
  if (constraint.kind === 'minProteinPerItem') {
    if (portion.protein >= constraint.grams) return 'ok';
    return portion.complete ? 'under' : 'unknown';
  }
  return null;
}

// ---- Alternatives of the same calories (owner, DL-91) ----

/**
 * What a new alternative of a plan item is measured against: the plan's own options first (the first whose
 * calories are known, every part linked to a food with values; else the first "up to N kcal", `capped`), then
 * the user's alternatives. undefined: nothing known.
 */
export function calorieReference(
  options: readonly PlanOption[],
  profiles: ProfilesByFood,
): { readonly optionKey: string; readonly kcal: number; readonly capped: boolean } | undefined {
  const known = (list: readonly PlanOption[]) => {
    for (const o of list) {
      const n = optionNutrients(o.parts, profiles);
      if (n.complete && n.kcal > 0) return { optionKey: o.key, kcal: n.kcal, capped: false };
    }
    for (const o of list)
      for (const c of o.constraints)
        if (c.kind === 'maxKcalPerItem' && c.kcal > 0) return { optionKey: o.key, kcal: c.kcal, capped: true };
    return undefined;
  };
  return known(options.filter((o) => !o.addedOn)) ?? known(options.filter((o) => o.addedOn));
}

/**
 * The amount of a food that has `kcal` calories, in grams or ml (its basis): steps of 5, or of 1 under 20.
 * `atMost`: for an "up to N kcal" limit, rounded down so the amount stays within it. undefined when the food's
 * calories are unknown or 0 (NUT-6).
 */
export function sameCalories(
  profile: Pick<NutritionProfile, 'basis' | 'nutrients'>,
  kcal: number,
  atMost = false,
): Quantity | undefined {
  const perBasis = profile.nutrients['energyKcal'];
  if (typeof perBasis !== 'number' || !(perBasis > 0) || !(kcal > 0)) return undefined;
  const raw = (kcal / perBasis) * profile.basis.quantity;
  const round = atMost ? Math.floor : Math.round;
  const value = raw < 20 ? Math.max(1, round(raw)) : Math.max(5, round(raw / 5) * 5);
  return {
    kind: 'amount',
    amount: { kind: 'exact', value },
    unit: profile.basis.unit === 'ml' ? { kind: 'ml' } : { kind: 'g' },
  };
}
