/**
 * Backup document format (DATA_MODEL §8, DAT-1, DAT-2, ADR 0008, threats T7 and T18).
 * Restore = parse → validate (this file) → migrate → replace everything in one transaction.
 */
import { z } from 'zod';
import { MAX_DRINK_ML } from '../water/water';
import { err, ok, type Result } from '../shared/result';
import { isId } from '../shared/id';
import { isInstant, type Instant } from '../shared/instant';
import { isDiaryDay } from '../shared/diaryDay';
import { diaryEntrySchema, mealStatusSchema } from '../diary/schema';
import { foodSchema, nutritionProfileSchema } from '../food/schema';
import { planActivationSchema, planSchema, planVersionSchema, quantitySchema } from '../plan/schema';
import { MAX_ADDITIONS, MAX_COFFEE_TYPES, MAX_NAME, SIZE_ML } from '../coffee/coffee';
import { MAX_MOVES } from '../diary/arrange';

/** Every store and its primary key (DATA_MODEL §5). The Dexie schema must match this list (tested). */
export const STORES = {
  profile: 'id',
  settings: 'id',
  goalChanges: 'id',
  foods: 'id',
  nutritionProfiles: 'id',
  foodMatchMemory: 'normalizedText',
  plans: 'id',
  planVersions: 'id',
  planActivations: 'id',
  diaryEntries: 'id',
  mealStatuses: 'id',
  dayRecords: 'diaryDay',
  measurements: 'id',
  waterEntries: 'id',
  coffeeEntries: 'id',
  workoutPrograms: 'id',
  workoutDays: 'diaryDay',
  blobs: 'id',
  meta: 'key',
} as const;
export type StoreName = keyof typeof STORES;
export const STORE_NAMES = Object.keys(STORES) as StoreName[];

/**
 * Stores that go into a backup. `blobs` (plan PDFs and page images) holds binary files that JSON
 * cannot carry as they are; they join the format with the import feature (DL-60).
 */
export const BACKUP_STORE_NAMES = STORE_NAMES.filter((s) => s !== 'blobs');

export type StoreDump = Partial<Record<StoreName, unknown[]>>;

export const FORMAT = 'coolcal-backup';
export const FORMAT_VERSION = 1;
export const DB_SCHEMA_VERSION = 1;
/** Larger files are refused before parsing (T7). */
export const MAX_BACKUP_BYTES = 100 * 1024 * 1024;

export interface BackupDocument {
  readonly format: typeof FORMAT;
  readonly formatVersion: number;
  readonly dbSchemaVersion: number;
  readonly exportedAt: Instant;
  readonly appVersion: string;
  readonly includesFiles: boolean;
  readonly stores: StoreDump;
}

export function buildBackup(stores: StoreDump, exportedAt: Instant, appVersion: string): BackupDocument {
  const picked: StoreDump = {};
  for (const name of BACKUP_STORE_NAMES) picked[name] = stores[name] ?? [];
  return {
    format: FORMAT,
    formatVersion: FORMAT_VERSION,
    dbSchemaVersion: DB_SCHEMA_VERSION,
    exportedAt,
    appVersion,
    includesFiles: false,
    stores: picked,
  };
}

// ---- Validation (T7) ----

const id = z.string().refine(isId, 'not an id');
const instant = z.string().refine(isInstant, 'not an instant');
const day = z.string().refine(isDiaryDay, 'not a diary day');
const finite = z.number().finite();
const meta = { id, userId: id, createdAt: instant, updatedAt: instant, deletedAt: instant.optional() };
const coffeeAddition = z.strictObject({ foodId: id, quantity: quantitySchema });
const planKey = z.string().min(1).max(100);
const itemMove = z.strictObject({ componentKey: planKey, fromMealKey: planKey, toMealKey: planKey });

/** Records that exist today get a strict schema; extra fields are refused (T7). */
const RECORD_SCHEMAS: Partial<Record<StoreName, z.ZodType>> = {
  profile: z.strictObject({
    ...meta,
    units: z.enum(['metric', 'imperial']),
    locale: z.enum(['he', 'en']),
    weekStart: z.number().int().min(0).max(6),
    dayStartHour: z.number().int().min(0).max(23),
    birthYearMonth: z
      .string()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
      .optional(),
    heightCm: finite.positive().optional(),
  }),
  settings: z.strictObject({
    ...meta,
    waterGlassMl: finite.positive(),
    waterTargetMl: finite.positive().optional(),
    backupReminderDays: z.number().int().positive(),
    lastBackupAt: instant.optional(),
    coffeeCountsAsWater: z.boolean(),
    coffeeTypes: z
      .array(
        z.strictObject({
          id: z.string().min(1).max(50),
          name: z.string().min(1).max(MAX_NAME),
          sizeMl: finite.min(SIZE_ML.min).max(SIZE_ML.max),
          additions: z.array(coffeeAddition).max(MAX_ADDITIONS),
        }),
      )
      .max(MAX_COFFEE_TYPES)
      .optional(),
    weighInIntervalDays: z.number().int().positive(),
    secaIntervalDays: z.number().int().positive(),
  }),
  goalChanges: z.strictObject({ ...meta, goal: z.enum(['cut', 'maintain', 'bulk']), effectiveFrom: day }),
  waterEntries: z.strictObject({ ...meta, diaryDay: day, at: instant, ml: finite.positive().max(MAX_DRINK_ML) }),
  measurements: z.strictObject({
    ...meta,
    takenAt: instant,
    diaryDay: day,
    kind: z.enum(['weight', 'waist', 'bodyFatPct', 'muscleMass']),
    value: finite.positive(),
    device: z.enum(['homeScale', 'seca', 'tape']),
    site: z.literal('navel').optional(),
    sessionId: id.optional(),
    note: z.string().max(2000).optional(),
  }),
  coffeeEntries: z.strictObject({
    ...meta,
    diaryDay: day,
    at: instant,
    typeId: z.string().min(1).max(50),
    name: z.string().min(1).max(MAX_NAME),
    sizeMl: finite.min(SIZE_ML.min).max(SIZE_ML.max),
    additions: z.array(coffeeAddition).max(MAX_ADDITIONS),
    diaryEntryId: id.optional(),
  }),
  workoutDays: z.strictObject({ ...meta, diaryDay: day, value: z.enum(['A', 'B', 'workout']) }),
  dayRecords: z.strictObject({ ...meta, diaryDay: day, moves: z.array(itemMove).max(MAX_MOVES) }),
  meta: z.strictObject({ key: z.enum(['userId']), value: z.string().max(200) }),
  plans: planSchema,
  planVersions: planVersionSchema,
  planActivations: planActivationSchema,
  diaryEntries: diaryEntrySchema,
  foods: foodSchema,
  nutritionProfiles: nutritionProfileSchema,
  mealStatuses: mealStatusSchema,
};

/** Stores whose features are not built yet accept plain objects that carry their primary key. */
const genericRecord = (key: string) =>
  z.record(z.string(), z.unknown()).refine((r) => typeof r[key] === 'string' && r[key] !== '', `missing ${key}`);

const documentSchema = z.strictObject({
  format: z.literal(FORMAT),
  formatVersion: z.number().int().positive(),
  dbSchemaVersion: z.number().int().positive(),
  exportedAt: instant,
  appVersion: z.string().max(50),
  includesFiles: z.boolean(),
  stores: z.strictObject(
    Object.fromEntries(
      BACKUP_STORE_NAMES.map((s) => [s, z.array(RECORD_SCHEMAS[s] ?? genericRecord(STORES[s])).optional()]),
    ) as Record<string, z.ZodOptional<z.ZodArray<z.ZodType>>>,
  ),
});

export type BackupProblem =
  | 'tooLarge'
  | 'notJson'
  | 'notABackup' // some other JSON file
  | 'newerVersion' // made by a newer app: update the app first
  | 'invalid' // looks like a backup but fails validation
  | 'duplicateKeys';

export interface BackupSummary {
  readonly exportedAt: Instant;
  readonly appVersion: string;
  /** Records per store, for the confirmation screen (T18) */
  readonly counts: Readonly<Partial<Record<StoreName, number>>>;
}

/** Reads, checks and (if older) migrates a backup. Nothing here touches the database. */
export function parseBackup(
  text: string,
  maxChars: number = MAX_BACKUP_BYTES,
): Result<{ doc: BackupDocument; summary: BackupSummary }, BackupProblem> {
  if (text.length > maxChars) return err('tooLarge');
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return err('notJson');
  }
  if (typeof raw !== 'object' || raw === null || (raw as { format?: unknown }).format !== FORMAT) {
    return err('notABackup');
  }
  const version = (raw as { formatVersion?: unknown }).formatVersion;
  if (typeof version === 'number' && version > FORMAT_VERSION) return err('newerVersion');

  const parsed = documentSchema.safeParse(raw);
  if (!parsed.success) return err('invalid');
  const doc = migrate(parsed.data as BackupDocument);

  const counts: Partial<Record<StoreName, number>> = {};
  for (const name of BACKUP_STORE_NAMES) {
    const records = (doc.stores[name] ?? []) as Record<string, unknown>[];
    const keys = new Set(records.map((r) => r[STORES[name]]));
    if (keys.size !== records.length) return err('duplicateKeys');
    counts[name] = records.length;
  }
  return ok({ doc, summary: { exportedAt: doc.exportedAt, appVersion: doc.appVersion, counts } });
}

/** Upgrades older formats to the current one (DATA_MODEL §9). Version 1 is the first, so nothing to do yet. */
function migrate(doc: BackupDocument): BackupDocument {
  return doc;
}

// ---- Reminder (DAT-5) ----

/**
 * A backup is due when the last one (or, if there was none, the start of use) is older than `days`.
 * Returns false when there is nothing to back up yet.
 */
export function backupDue(
  lastBackupAt: Instant | undefined,
  firstUseAt: Instant | undefined,
  now: Date,
  days: number,
): boolean {
  const since = lastBackupAt ?? firstUseAt;
  if (!since) return false;
  return now.getTime() - new Date(since).getTime() > days * 86_400_000;
}

/** 'coolcal-backup-2027-01-05.json' */
export function backupFileName(exportedAt: Instant, encrypted: boolean): string {
  return `coolcal-backup-${exportedAt.slice(0, 10)}${encrypted ? '' : '-UNENCRYPTED'}.json`;
}
