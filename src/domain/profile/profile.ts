/**
 * Profile, preferences, goal history and settings (PRO-1…PRO-5, DATA_MODEL §4.1).
 * Everything is stored in canonical units (PRO-4); onboarding input arrives in the user's display units.
 */
import type { CoffeeType } from '../coffee/coffee';
import { z } from 'zod';
import { err, ok, type Result } from '../shared/result';
import type { RecordMeta } from '../shared/record';
import type { DiaryDay } from '../shared/diaryDay';
import type { Instant } from '../shared/instant';
import { fromDisplayUnit, type UnitSystem } from '../units/display';

export type Goal = 'cut' | 'maintain' | 'bulk';
export type AppLocale = 'he' | 'en';
export type WeightDevice = 'homeScale' | 'seca';

export interface Preferences {
  readonly units: UnitSystem;
  readonly locale: AppLocale;
  /** 0 = Sunday (default) … 6 = Saturday (I18N-4) */
  readonly weekStart: number;
  /** Diary day starts at this local hour (default 4, Q-9, DL-36) */
  readonly dayStartHour: number;
}

export interface UserProfile extends RecordMeta, Preferences {
  /** 'YYYY-MM' (Q-12 default: birth year + month) */
  readonly birthYearMonth?: string;
  readonly heightCm?: number;
}

/** Append-only: the goal for a day is the latest change with effectiveFrom ≤ day (PRO-3). */
export interface GoalChange extends RecordMeta {
  readonly goal: Goal;
  readonly effectiveFrom: DiaryDay;
}

export interface Settings extends RecordMeta {
  /** One tap on the glass adds this much (HYD-1, DL-48) */
  readonly waterGlassMl: number;
  /** Optional daily target, in ml (HYD-3) */
  readonly waterTargetMl?: number;
  /** Remind about a backup after this many days (DAT-5) */
  readonly backupReminderDays: number;
  readonly lastBackupAt?: Instant;
  readonly coffeeCountsAsWater: boolean;
  /** The user's coffee types (COF-1); absent: the default ones */
  readonly coffeeTypes?: readonly CoffeeType[];
  readonly weighInIntervalDays: number;
  readonly secaIntervalDays: number;
}

export const DEFAULT_PREFERENCES: Preferences = { units: 'metric', locale: 'he', weekStart: 0, dayStartHour: 4 };

export const DEFAULT_SETTINGS = {
  waterGlassMl: 250,
  backupReminderDays: 7,
  coffeeCountsAsWater: false,
  weighInIntervalDays: 7,
  secaIntervalDays: 14,
} as const satisfies Omit<Settings, keyof RecordMeta | 'lastBackupAt'>;

/** The goal in force on a day, or null before the first goal (PRO-3). */
export function goalOn(changes: readonly GoalChange[], day: DiaryDay): Goal | null {
  // Latest by effective date, then by creation time, then by id (UUIDv7 ids grow with time).
  const key = (c: GoalChange) => `${c.effectiveFrom}|${c.createdAt}|${c.id}`;
  let best: GoalChange | null = null;
  for (const c of changes) {
    if (c.deletedAt || c.effectiveFrom > day) continue;
    if (!best || key(c) > key(best)) best = c;
  }
  return best?.goal ?? null;
}

// ---- Preferences ----

export type PreferenceProblem = 'weekStart' | 'dayStartHour';

export function preferenceProblems(p: Partial<Preferences>): PreferenceProblem[] {
  const problems: PreferenceProblem[] = [];
  if (p.weekStart !== undefined && !(Number.isInteger(p.weekStart) && p.weekStart >= 0 && p.weekStart <= 6)) {
    problems.push('weekStart');
  }
  if (
    p.dayStartHour !== undefined &&
    !(Number.isInteger(p.dayStartHour) && p.dayStartHour >= 0 && p.dayStartHour <= 23)
  ) {
    problems.push('dayStartHour');
  }
  return problems;
}

// ---- Onboarding (PRO-1, PRO-2, PRO-5) ----

/** What the form sends, in the user's display units. Everything except the goal may be left empty (PRO-5). */
export const onboardingInputSchema = z.object({
  goal: z.enum(['cut', 'maintain', 'bulk']).optional(),
  units: z.enum(['metric', 'imperial']),
  locale: z.enum(['he', 'en']),
  birthYearMonth: z.string().optional(),
  height: z.number().optional(),
  weight: z.number().optional(),
  waist: z.number().optional(),
  weightDevice: z.enum(['homeScale', 'seca']),
});
export type OnboardingInput = z.infer<typeof onboardingInputSchema>;

/** Validated onboarding data in canonical units (kg, cm). */
export interface OnboardingData {
  readonly goal: Goal;
  readonly preferences: Preferences;
  readonly birthYearMonth?: string;
  readonly heightCm?: number;
  readonly weightKg?: number;
  readonly waistCm?: number;
  readonly weightDevice: WeightDevice;
}

export type OnboardingField = 'goal' | 'birthYearMonth' | 'height' | 'weight' | 'waist' | 'form';

// Plausible adult ranges, in canonical units. They catch typos (e.g. 1.65 for height), not unusual bodies.
const RANGES = { heightCm: [100, 250], weightKg: [25, 350], waistCm: [40, 250] } as const;
const inRange = (v: number, [lo, hi]: readonly [number, number]) => Number.isFinite(v) && v >= lo && v <= hi;
const YEAR_MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

/**
 * @param currentYearMonth 'YYYY-MM' today, to reject a birth month in the future
 * @returns canonical data, or the list of fields to fix (the UI translates them)
 */
export function parseOnboarding(raw: unknown, currentYearMonth: string): Result<OnboardingData, OnboardingField[]> {
  const parsed = onboardingInputSchema.safeParse(raw);
  if (!parsed.success) return err(['form']);
  const input = parsed.data;
  const problems: OnboardingField[] = [];

  if (!input.goal) problems.push('goal');

  const birth = input.birthYearMonth?.trim() || undefined;
  if (birth !== undefined) {
    const m = YEAR_MONTH.exec(birth);
    if (!m || Number(m[1]) < 1900 || birth > currentYearMonth) problems.push('birthYearMonth');
  }

  const toCm = (v: number | undefined) => (v === undefined ? undefined : fromDisplayUnit(v, 'length', input.units));
  const heightCm = toCm(input.height);
  const waistCm = toCm(input.waist);
  const weightKg = input.weight === undefined ? undefined : fromDisplayUnit(input.weight, 'bodyMass', input.units);
  if (heightCm !== undefined && !inRange(heightCm, RANGES.heightCm)) problems.push('height');
  if (weightKg !== undefined && !inRange(weightKg, RANGES.weightKg)) problems.push('weight');
  if (waistCm !== undefined && !inRange(waistCm, RANGES.waistCm)) problems.push('waist');

  if (problems.length > 0 || !input.goal) return err(problems);
  return ok({
    goal: input.goal,
    preferences: { ...DEFAULT_PREFERENCES, units: input.units, locale: input.locale },
    weightDevice: input.weightDevice,
    ...(birth !== undefined && { birthYearMonth: birth }),
    ...(heightCm !== undefined && { heightCm }),
    ...(weightKg !== undefined && { weightKg }),
    ...(waistCm !== undefined && { waistCm }),
  });
}
