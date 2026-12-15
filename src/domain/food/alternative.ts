/**
 * Alternatives of a plan item (owner, DL-91, DL-92). An item is a kind of part of a meal: a carb, a protein, a
 * fat, a vegetable. An alternative is matched by what that kind is about: a carb by its carbohydrate, a protein
 * by its protein, a fat by its fat, anything else by its calories; the calories are shown next to it either way.
 */
import type { ComponentCategory, OptionPart, PlanOption } from '../plan/plan';
import type { Quantity } from '../units/quantity';
import { nutrientsOf, type NutritionProfile, type ProfilesByFood } from './food';
import { searchWords } from './reference';

export type Measure = 'energyKcal' | 'carbohydrate' | 'protein' | 'fat';
export type FoodKind = 'carb' | 'protein' | 'fat' | 'vegetable';

/** What an item of a kind is matched by. A vegetable, dairy, a drink or "other": by calories. */
export const measureOf = (category: ComponentCategory | undefined): Measure =>
  category === 'carb' ? 'carbohydrate' : category === 'protein' ? 'protein' : category === 'fat' ? 'fat' : 'energyKcal';

/**
 * The kind a food mainly is, from its values: under 40 kcal per 100 g is a vegetable; half its calories or more
 * from carbohydrate is a carb; a quarter or more from protein is a protein (cheese, eggs); half or more from fat
 * is a fat. undefined when it is none of these clearly (milk).
 */
export function foodKind(profile: Pick<NutritionProfile, 'basis' | 'nutrients'>): FoodKind | undefined {
  const n = profile.nutrients;
  const kcal = n['energyKcal'];
  if (typeof kcal !== 'number' || !(kcal > 0)) return undefined;
  if (profile.basis.unit === 'g' && (kcal * 100) / profile.basis.quantity < 40) return 'vegetable';
  const share = (value: number | null | undefined, kcalPerGram: number) =>
    typeof value === 'number' ? (value * kcalPerGram) / kcal : 0;
  if (share(n['carbohydrate'], 4) >= 0.5) return 'carb';
  if (share(n['protein'], 4) >= 0.25) return 'protein';
  if (share(n['fat'], 9) >= 0.5) return 'fat';
  return undefined;
}

/** Common words of a plan line for each kind, when no food is linked yet. */
const KIND_WORDS: Readonly<Record<FoodKind, readonly string[]>> = {
  carb: [
    'לחם',
    'לחמניה',
    'פיתה',
    'פריכית',
    'פריכיות',
    'קרקר',
    'קרקרים',
    'טורטיה',
    'אורז',
    'פסטה',
    'קוסקוס',
    'בורגול',
    'קינואה',
    'פתיתים',
    'כוסמת',
    'תפוח',
    'תפוחי',
    'בטטה',
    'תירס',
    'שיבולת',
    'קורנפלקס',
    'דגני',
    'גרנולה',
    'עדשים',
    'שעועית',
    'קטניות',
    'פרי',
    'פירות',
    'בננה',
  ],
  protein: [
    'עוף',
    'הודו',
    'חזה',
    'פרגית',
    'בקר',
    'דג',
    'דגים',
    'סלמון',
    'טונה',
    'ביצה',
    'ביצים',
    'חלבון',
    'קוטג',
    'גבינה',
    'גבינת',
    'יוגורט',
    'טופו',
    'שניצל',
    'קציצות',
    'סטייק',
  ],
  fat: ['שמן', 'טחינה', 'אבוקדו', 'אגוזים', 'שקדים', 'זיתים', 'חמאה', 'גרעינים'],
  vegetable: ['ירק', 'ירקות', 'סלט', 'מלפפון', 'עגבניה', 'עגבניות', 'חסה'],
};
const KIND_INDEX: ReadonlyMap<string, FoodKind> = new Map(
  (Object.entries(KIND_WORDS) as [FoodKind, readonly string[]][]).flatMap(([kind, words]) =>
    words.map((w) => [searchWords(w)[0] ?? w, kind] as const),
  ),
);

/** The kind a plan line names ("2 slices of bread" → carb), by its words; undefined when none is named. */
export function kindOfText(text: string): FoodKind | undefined {
  for (const word of searchWords(text)) {
    // Up to two prefix letters: "והירקות" (and the vegetables).
    const one = word.replace(/^[והבלמש]/, '');
    const kind = KIND_INDEX.get(word) ?? KIND_INDEX.get(one) ?? KIND_INDEX.get(one.replace(/^[והבלמש]/, ''));
    if (kind) return kind;
  }
  return undefined;
}

/**
 * The kind of an item: as set on it, else the kind most of its options are (a linked food by its values, else
 * by its words). undefined on a tie or when nothing tells.
 */
export function itemKind(
  item: { readonly category?: ComponentCategory; readonly options: readonly PlanOption[] },
  profiles: ProfilesByFood,
): ComponentCategory | undefined {
  if (item.category) return item.category;
  const votes = new Map<FoodKind, number>();
  for (const o of item.options) {
    const part = o.parts[0];
    if (!part) continue;
    const profile = part.foodId ? profiles.get(part.foodId) : undefined;
    const kind = (profile && foodKind(profile)) ?? kindOfText(part.foodText);
    if (kind) votes.set(kind, (votes.get(kind) ?? 0) + 1);
  }
  const ranked = [...votes].sort((a, b) => b[1] - a[1]);
  if (!ranked[0] || ranked[1]?.[1] === ranked[0][1]) return undefined;
  return ranked[0][0];
}

/** Calories, carbohydrate, protein and fat of one portion; a nutrient is there only when every part has it. */
export type PortionValues = { readonly energyKcal: number } & Partial<Record<Exclude<Measure, 'energyKcal'>, number>>;

function portionValues(parts: readonly OptionPart[], profiles: ProfilesByFood): PortionValues | undefined {
  const sums: Partial<Record<Measure, number>> = {};
  const missing = new Set<Measure>();
  for (const part of parts) {
    const profile = part.foodId ? profiles.get(part.foodId) : undefined;
    const values = profile ? nutrientsOf(profile, part.quantity) : null;
    if (!values?.ok) return undefined;
    for (const m of ['energyKcal', 'carbohydrate', 'protein', 'fat'] as const) {
      const v = values.value[m];
      if (typeof v === 'number') sums[m] = (sums[m] ?? 0) + v;
      else missing.add(m);
    }
  }
  if (missing.has('energyKcal') || !(sums.energyKcal !== undefined && sums.energyKcal > 0)) return undefined;
  const out: Record<string, number> = {};
  for (const [m, v] of Object.entries(sums)) if (!missing.has(m as Measure)) out[m] = v;
  return out as PortionValues;
}

export interface ItemReference {
  readonly optionKey: string;
  readonly values: PortionValues;
  /** From an "up to N kcal" limit: only the calories are known, and they are a ceiling */
  readonly capped: boolean;
}

/**
 * What a new alternative is compared with: the plan's own options first (the first whose values are known,
 * every part linked to a food with values; else the first "up to N kcal"), then the user's alternatives, so one
 * that was not equivalent does not move the measure. undefined: nothing known.
 */
export function itemReference(options: readonly PlanOption[], profiles: ProfilesByFood): ItemReference | undefined {
  const known = (list: readonly PlanOption[]): ItemReference | undefined => {
    for (const o of list) {
      const values = portionValues(o.parts, profiles);
      if (values) return { optionKey: o.key, values, capped: false };
    }
    for (const o of list)
      for (const c of o.constraints)
        if (c.kind === 'maxKcalPerItem' && c.kcal > 0)
          return { optionKey: o.key, values: { energyKcal: c.kcal }, capped: true };
    return undefined;
  };
  return known(options.filter((o) => !o.addedOn)) ?? known(options.filter((o) => o.addedOn));
}

/** The measure actually used: the kind's, or calories when the reference does not have it (or has none of it). */
export function measureFor(category: ComponentCategory | undefined, reference: ItemReference | undefined): Measure {
  const measure = measureOf(category);
  const target = reference?.values[measure];
  return target !== undefined && target > 0 ? measure : 'energyKcal';
}

/**
 * The amount of a food with `target` of a measure (e.g. 30 g carbohydrate), in grams or ml (its basis): steps of
 * 5, or of 1 under 20. `atMost`: for an "up to" limit, rounded down so it stays within it. undefined when the
 * food's value is unknown or 0 (NUT-6).
 */
export function sameAmount(
  profile: Pick<NutritionProfile, 'basis' | 'nutrients'>,
  measure: Measure,
  target: number,
  atMost = false,
): Quantity | undefined {
  const perBasis = profile.nutrients[measure];
  if (typeof perBasis !== 'number' || !(perBasis > 0) || !(target > 0)) return undefined;
  const raw = (target / perBasis) * profile.basis.quantity;
  const round = atMost ? Math.floor : Math.round;
  const value = raw < 20 ? Math.max(1, round(raw)) : Math.max(5, round(raw / 5) * 5);
  return {
    kind: 'amount',
    amount: { kind: 'exact', value },
    unit: profile.basis.unit === 'ml' ? { kind: 'ml' } : { kind: 'g' },
  };
}

/** A short name for the menu, like the plan's lines: a database name up to its first comma ("אורז לבן, מבושל"). */
export const menuName = (name: string): string => name.split(',')[0]?.trim() || name.trim();
