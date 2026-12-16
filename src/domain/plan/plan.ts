/**
 * Nutrition plans (PLN-1…PLN-15, DATA_MODEL §4.3–4.4).
 * A plan has versions; a version holds day templates → meals → components → options → parts.
 * Quantities are stored as written (PLN-12). A draft is editable; activation makes it final.
 */
import type { DiaryDay } from '../shared/diaryDay';
import { weekdayOf } from '../shared/diaryDay';
import type { Id } from '../shared/id';
import type { Instant } from '../shared/instant';
import type { RecordMeta } from '../shared/record';
import { quantityProblems, type Quantity } from '../units/quantity';

// ---- Structure ----

/** How sure the import was about a field (IMP-4). Manual edits are 'parsed'. */
export type Confidence = 'parsed' | 'uncertain' | 'missing';

export interface ImportInfo {
  /** The OCR line this came from, shown next to the page image during review (IMP-5) */
  readonly sourceLine: string;
  readonly page?: number;
  /** Per field: 'foodText', 'quantity', … */
  readonly confidence: Readonly<Record<string, Confidence>>;
}

export interface OptionPart {
  readonly foodText: string;
  /** Matched catalogue food (IMP-7), once the catalogue exists */
  readonly foodId?: Id;
  readonly quantity: Quantity;
  readonly attributes?: { readonly fatPercent?: number };
}

export type Constraint =
  | { readonly kind: 'maxKcalPerItem'; readonly kcal: number } // "up to 100 kcal"
  // "at least 20 g protein"; `preferred`: "preferably", a wish of the plan, not a rule (owner, DL-83)
  | { readonly kind: 'minProteinPerItem'; readonly grams: number; readonly preferred: boolean }
  | { readonly kind: 'frequency'; readonly times: number; readonly per: 'day' | 'week' } // "once a week"
  | { readonly kind: 'text'; readonly text: string };

export interface PlanOption {
  readonly key: string;
  /** More than one part = composite, e.g. "½ cup cottage + vegetables" (PLN-14) */
  readonly parts: readonly OptionPart[];
  readonly constraints: readonly Constraint[];
  readonly note?: string;
  /** Text of a "**" footnote this option refers to (IMP-11) */
  readonly footnote?: string;
  readonly importInfo?: ImportInfo;
  /** The day the user added it on Today as an alternative of its item, not from the plan (owner, DL-91) */
  readonly addedOn?: DiaryDay;
}

export type Selection =
  { readonly kind: 'chooseOne' } | { readonly kind: 'chooseN'; readonly n: number } | { readonly kind: 'free' };

export type ComponentCategory = 'protein' | 'carb' | 'fat' | 'vegetable' | 'dairy' | 'drink' | 'other';

export interface Component {
  readonly key: string;
  readonly label?: string;
  readonly category?: ComponentCategory;
  readonly selection: Selection;
  readonly options: readonly PlanOption[];
  readonly defaultOptionKey?: string;
}

export interface Meal {
  readonly key: string;
  readonly name: string;
  /** "If needed": skipping it is not non-adherence (PLN-11) */
  readonly optional: boolean;
  /** Shows "eaten out" for this meal (CHK-14) */
  readonly allowEatenOut: boolean;
  /**
   * Eaten by portion as the plan writes it, with no calorie counting, e.g. a Friday meal (owner, DL-96): its items
   * ask for no product (CHK-13) and its entries stay out of the day's calories and macros.
   */
  readonly byPortion?: boolean;
  readonly components: readonly Component[];
}

export interface DayTemplate {
  readonly key: string;
  readonly name: string;
  /** 0 = Sunday … 6 = Saturday (PLN-10) */
  readonly weekdays: readonly number[];
  readonly meals: readonly Meal[];
}

export type TargetNutrient = 'energyKcal' | 'protein' | 'carbohydrate' | 'fat' | 'fiber';
export interface NutrientTarget {
  readonly ideal?: number;
  readonly min?: number;
  readonly max?: number;
  readonly source: 'dietitian' | 'manual';
}
export type TargetSet = Readonly<Partial<Record<TargetNutrient, NutrientTarget>>>;

export type PlanSource =
  { readonly kind: 'manual' } | { readonly kind: 'import'; readonly blobId?: Id; readonly ocrEngineVersion: string };

export interface Plan extends RecordMeta {
  readonly name: string;
  readonly archivedAt?: Instant;
}

export interface PlanVersion extends RecordMeta {
  readonly planId: Id;
  /** 1, 2, 3 … within the plan */
  readonly number: number;
  readonly status: 'draft' | 'final';
  readonly basedOnVersionId?: Id;
  readonly source: PlanSource;
  /** General instructions, shown but not enforced (PLN-7) */
  readonly instructions: readonly string[];
  readonly targets: TargetSet;
  readonly dayTemplates: readonly DayTemplate[];
  /** Set once a diary entry refers to the version; it never changes after that (PLN-3) */
  readonly lockedAt?: Instant;
}

/** Append-only: the version in force on a day is the latest activation with effectiveFrom ≤ day (PLN-4). */
export interface PlanActivation extends RecordMeta {
  /** null = no plan from this day */
  readonly planVersionId: Id | null;
  readonly effectiveFrom: DiaryDay;
}

// ---- Rules ----

/** The plan version in force on a day, or null (PLN-4). Ties go to the later record, like goals (PRO-3). */
export function activeVersionIdOn(activations: readonly PlanActivation[], day: DiaryDay): Id | null {
  const key = (a: PlanActivation) => `${a.effectiveFrom}|${a.createdAt}|${a.id}`;
  let best: PlanActivation | null = null;
  for (const a of activations) {
    if (a.deletedAt || a.effectiveFrom > day) continue;
    if (!best || key(a) > key(best)) best = a;
  }
  return best?.planVersionId ?? null;
}

/** The day template for a diary day (PLN-10), or undefined if no template covers that weekday. */
export function templateFor(version: Pick<PlanVersion, 'dayTemplates'>, day: DiaryDay): DayTemplate | undefined {
  const weekday = weekdayOf(day);
  return version.dayTemplates.find((t) => t.weekdays.includes(weekday));
}

export type PlanProblemCode =
  | 'noTemplates'
  | 'weekdayNotCovered'
  | 'weekdayTwice'
  | 'badWeekday'
  | 'noMeals'
  | 'emptyName'
  | 'noComponents'
  | 'noOptions'
  | 'noParts'
  | 'chooseNTooMany'
  | 'emptyFoodText'
  | 'badQuantity'
  | 'missingField' // the import could not read it and nobody filled it in (IMP-6)
  | 'duplicateKey'
  | 'badDefaultOption'
  | 'badConstraint'
  | 'badTarget';

export interface PlanProblem {
  readonly code: PlanProblemCode;
  /** Where: e.g. 't0.m1.c0.o2.p0', or 'weekday:5' */
  readonly at: string;
}

const positive = (n: number) => Number.isFinite(n) && n > 0;

/** Everything that stops a draft from being activated (DATA_MODEL §4.3 invariants). Empty = ready. */
export function finalizeProblems(version: Pick<PlanVersion, 'dayTemplates' | 'targets'>): PlanProblem[] {
  const problems: PlanProblem[] = [];
  const add = (code: PlanProblemCode, at: string) => problems.push({ code, at });
  const unique = (keys: readonly string[], at: string) => {
    if (new Set(keys).size !== keys.length) add('duplicateKey', at);
  };

  if (version.dayTemplates.length === 0) add('noTemplates', '');
  const coveredBy = new Map<number, number>();
  unique(
    version.dayTemplates.map((t) => t.key),
    'templates',
  );
  version.dayTemplates.forEach((t, ti) => {
    const tAt = `t${ti}`;
    if (!t.name.trim()) add('emptyName', tAt);
    for (const d of t.weekdays) {
      if (!Number.isInteger(d) || d < 0 || d > 6) add('badWeekday', tAt);
      else coveredBy.set(d, (coveredBy.get(d) ?? 0) + 1);
    }
    if (t.meals.length === 0) add('noMeals', tAt);
    unique(
      t.meals.map((m) => m.key),
      tAt,
    );
    t.meals.forEach((m, mi) => {
      const mAt = `${tAt}.m${mi}`;
      if (!m.name.trim()) add('emptyName', mAt);
      if (m.components.length === 0) add('noComponents', mAt);
      unique(
        m.components.map((c) => c.key),
        mAt,
      );
      m.components.forEach((c, ci) => {
        const cAt = `${mAt}.c${ci}`;
        if (c.options.length === 0) add('noOptions', cAt);
        if (
          c.selection.kind === 'chooseN' &&
          !(Number.isInteger(c.selection.n) && c.selection.n >= 1 && c.selection.n <= c.options.length)
        ) {
          add('chooseNTooMany', cAt);
        }
        unique(
          c.options.map((o) => o.key),
          cAt,
        );
        if (c.defaultOptionKey !== undefined && !c.options.some((o) => o.key === c.defaultOptionKey))
          add('badDefaultOption', cAt);
        c.options.forEach((o, oi) => {
          const oAt = `${cAt}.o${oi}`;
          if (o.parts.length === 0) add('noParts', oAt);
          if (o.importInfo && Object.values(o.importInfo.confidence).includes('missing')) add('missingField', oAt);
          for (const k of o.constraints) {
            const ok =
              k.kind === 'maxKcalPerItem'
                ? positive(k.kcal)
                : k.kind === 'minProteinPerItem'
                  ? positive(k.grams)
                  : k.kind === 'frequency'
                    ? Number.isInteger(k.times) && k.times > 0
                    : k.text.trim() !== '';
            if (!ok) add('badConstraint', oAt);
          }
          o.parts.forEach((p, pi) => {
            const pAt = `${oAt}.p${pi}`;
            if (!p.foodText.trim()) add('emptyFoodText', pAt);
            if (quantityProblems(p.quantity).length > 0) add('badQuantity', pAt);
          });
        });
      });
    });
  });
  for (let d = 0; d <= 6; d++) {
    const n = coveredBy.get(d) ?? 0;
    if (version.dayTemplates.length > 0 && n === 0) add('weekdayNotCovered', `weekday:${d}`);
    if (n > 1) add('weekdayTwice', `weekday:${d}`);
  }
  for (const nutrient of badTargets(version.targets)) add('badTarget', nutrient);
  return problems;
}

/** The nutrients whose target is not valid: a number that is negative or not finite, or a range upside down. */
export function badTargets(targets: TargetSet): TargetNutrient[] {
  const bad: TargetNutrient[] = [];
  for (const [nutrient, t] of Object.entries(targets) as [TargetNutrient, NutrientTarget | undefined][]) {
    const values = [t?.ideal, t?.min, t?.max].filter((v): v is number => v !== undefined);
    if (
      values.some((v) => !(Number.isFinite(v) && v >= 0)) ||
      (t?.min !== undefined && t.max !== undefined && t.min > t.max)
    )
      bad.push(nutrient);
  }
  return bad;
}

/**
 * A new draft that starts as a copy of `version` (PLN-15). Keys are kept (DL-31) so versions can be
 * compared; import details are dropped, since the copy is no longer the import's raw result.
 */
export function duplicateVersion(
  version: PlanVersion,
  meta: Pick<RecordMeta, 'id' | 'createdAt' | 'updatedAt'>,
  number: number,
): PlanVersion {
  const stripImport = (o: PlanOption): PlanOption => {
    const copy: { -readonly [K in keyof PlanOption]: PlanOption[K] } = { ...o };
    delete copy.importInfo;
    return copy;
  };
  return {
    id: meta.id,
    userId: version.userId,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
    planId: version.planId,
    number,
    status: 'draft',
    basedOnVersionId: version.id,
    source: { kind: 'manual' },
    instructions: [...version.instructions],
    targets: structuredClone(version.targets),
    dayTemplates: version.dayTemplates.map((t) => ({
      ...t,
      weekdays: [...t.weekdays],
      meals: t.meals.map((m) => ({
        ...m,
        components: m.components.map((c) => ({ ...c, options: c.options.map(stripImport) })),
      })),
    })),
  };
}

/**
 * Whether a draft says the same as a version: the same menu, instructions and targets. Import notes and the
 * order of fields do not count. An edit copy that says the same holds no changes (DL-103).
 */
export function sameMenu(draft: PlanVersion, version: PlanVersion): boolean {
  const content = (v: PlanVersion) => {
    const copy = duplicateVersion(v, v, 0);
    return canonical({ instructions: copy.instructions, targets: copy.targets, dayTemplates: copy.dayTemplates });
  };
  return content(draft) === content(version);
}

function canonical(value: unknown): string {
  return JSON.stringify(value, (_, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v,
  );
}
