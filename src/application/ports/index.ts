/**
 * Ports: the interfaces the application core needs from the outside world (ARCHITECTURE §4.3, ADR 0006).
 * Adapters implement them (Dexie in the app, in-memory in tests, a server later: CON-8).
 */
import type { Id } from '../../domain/shared/id';
import type { GoalChange, Settings, UserProfile } from '../../domain/profile/profile';
import type { Measurement } from '../../domain/body/measurement';
import type { Plan, PlanActivation, PlanVersion } from '../../domain/plan/plan';
import type { DiaryEntry, MealStatus } from '../../domain/diary/diary';
import type { DayRecord } from '../../domain/diary/arrange';
import type { Food, NutritionProfile } from '../../domain/food/food';
import type { ReferenceSet } from '../../domain/food/reference';
import type { WaterEntry } from '../../domain/water/water';
import type { WorkoutDay } from '../../domain/workout/workout';
import type { CoffeeEntry } from '../../domain/coffee/coffee';
import type { DiaryDay } from '../../domain/shared/diaryDay';
import type { StoredFile } from '../../domain/import/storedFile';
import type { StoreDump } from '../../domain/backup/backup';
import type { EncryptedEnvelope } from '../../domain/backup/envelope';
import type { Result } from '../../domain/shared/result';

export interface Clock {
  now(): Date;
  /** Local offset from UTC in minutes at that moment, e.g. +120 in Israeli winter */
  utcOffsetMinutes(at: Date): number;
}

export interface IdGenerator {
  next(): Id;
}

export interface StorageStatus {
  readonly persisted: boolean | 'unsupported';
  readonly usageBytes?: number;
  readonly quotaBytes?: number;
}

/** navigator.storage: ask the browser not to evict our data (DAT-6, DL-4). */
export interface StoragePersistence {
  status(): Promise<StorageStatus>;
  request(): Promise<boolean | 'unsupported'>;
}

export interface ProfileRepository {
  get(): Promise<UserProfile | undefined>;
  put(profile: UserProfile): Promise<void>;
}

export interface SettingsRepository {
  get(): Promise<Settings | undefined>;
  put(settings: Settings): Promise<void>;
}

export interface GoalChangeRepository {
  list(): Promise<GoalChange[]>;
  add(change: GoalChange): Promise<void>;
}

export interface MeasurementRepository {
  add(measurement: Measurement): Promise<void>;
  list(): Promise<Measurement[]>;
  get(id: Id): Promise<Measurement | undefined>;
  /** A changed value or a soft delete (BOD-5) */
  put(measurement: Measurement): Promise<void>;
}

/** Small key-value store for app-level facts: the local user id, schema version (DATA_MODEL §5). */
export interface MetaRepository {
  get(key: MetaKey): Promise<string | undefined>;
  put(key: MetaKey, value: string): Promise<void>;
}
export type MetaKey = 'userId';

/** Page images and PDFs kept with a plan version (IMP-5, IMP-10). */
export interface FileRepository {
  add(file: StoredFile): Promise<void>;
  listByVersion(planVersionId: Id): Promise<StoredFile[]>;
  deleteByVersion(planVersionId: Id): Promise<void>;
}

/** Plans, their versions and the activation timeline (PLN-1…PLN-6). */
export interface PlanRepository {
  getPlan(id: Id): Promise<Plan | undefined>;
  putPlan(plan: Plan): Promise<void>;
  listPlans(): Promise<Plan[]>;
  getVersion(id: Id): Promise<PlanVersion | undefined>;
  putVersion(version: PlanVersion): Promise<void>;
  listVersions(planId: Id): Promise<PlanVersion[]>;
  listActivations(): Promise<PlanActivation[]>;
  addActivation(activation: PlanActivation): Promise<void>;
}

/** The food diary of a day (CHK-*). Lists include soft-deleted records; the core filters them. */
export interface DiaryRepository {
  listEntries(day: DiaryDay): Promise<DiaryEntry[]>;
  putEntry(entry: DiaryEntry): Promise<void>;
  listMealStatuses(day: DiaryDay): Promise<MealStatus[]>;
  putMealStatus(status: MealStatus): Promise<void>;
}

/** The food catalogue: foods and their profile versions (NUT-*). Lists include soft-deleted records. */
export interface FoodRepository {
  getFood(id: Id): Promise<Food | undefined>;
  putFood(food: Food): Promise<void>;
  listFoods(): Promise<Food[]>;
  getProfile(id: Id): Promise<NutritionProfile | undefined>;
  putProfile(profile: NutritionProfile): Promise<void>;
}

/** Water drunk on a day (HYD-*). Lists include soft-deleted records; the core filters them. */
export interface WaterRepository {
  listDay(day: DiaryDay): Promise<WaterEntry[]>;
  get(id: Id): Promise<WaterEntry | undefined>;
  put(entry: WaterEntry): Promise<void>;
}

/** Cups of coffee of a day (COF-1). Lists include soft-deleted records; the core filters them. */
export interface CoffeeRepository {
  listDay(day: DiaryDay): Promise<CoffeeEntry[]>;
  get(id: Id): Promise<CoffeeEntry | undefined>;
  put(entry: CoffeeEntry): Promise<void>;
}

/** Days with a workout (WRK-2, DL-108), one record per diary day, soft-deleted when unticked. */
export interface WorkoutRepository {
  get(day: DiaryDay): Promise<WorkoutDay | undefined>;
  put(day: WorkoutDay): Promise<void>;
}

/** What is kept about a diary day, one record per day (DL-113: items moved between meals). */
export interface DayRecordRepository {
  get(day: DiaryDay): Promise<DayRecord | undefined>;
  put(record: DayRecord): Promise<void>;
}

export interface Repositories {
  readonly profile: ProfileRepository;
  readonly settings: SettingsRepository;
  readonly goals: GoalChangeRepository;
  readonly measurements: MeasurementRepository;
  readonly meta: MetaRepository;
  readonly plans: PlanRepository;
  readonly files: FileRepository;
  readonly diary: DiaryRepository;
  readonly foods: FoodRepository;
  readonly water: WaterRepository;
  readonly workouts: WorkoutRepository;
  readonly coffee: CoffeeRepository;
  readonly days: DayRecordRepository;
}

/**
 * Runs one use case's storage work as a single transaction (NFR-5): either everything is saved or nothing is.
 * Inside `work`, only await the repositories (no network, no timers), or the transaction may close early.
 */
export interface UnitOfWork {
  read<T>(work: (repos: Repositories) => Promise<T>): Promise<T>;
  write<T>(work: (repos: Repositories) => Promise<T>): Promise<T>;
}

/** Whole-database operations for backup, restore and "delete all" (DAT-1, DAT-2, DAT-4). Each is one transaction. */
export interface DataStore {
  dumpAll(): Promise<StoreDump>;
  /** Clears every store, then writes `stores`. All or nothing (T7). */
  replaceAll(stores: StoreDump): Promise<void>;
  clearAll(): Promise<void>;
}

/** Passphrase encryption of a backup (ADR 0008). */
export interface BackupCrypto {
  encrypt(plaintext: Uint8Array<ArrayBuffer>, passphrase: string): Promise<EncryptedEnvelope>;
  decrypt(
    envelope: EncryptedEnvelope,
    passphrase: string,
  ): Promise<Result<Uint8Array<ArrayBuffer>, 'wrongPassphraseOrDamaged'>>;
}

/**
 * Hands a file to the user: the iOS share sheet (Files, iCloud Drive, Mail), or a download where sharing
 * files is not supported. Safari opens the share sheet only right after a tap, so call it first thing in
 * a tap handler, with the file already prepared (DL-61).
 */
export interface FileSharing {
  /** 'cancelled' = the user closed the share sheet without saving */
  /** `type` is the file's media type; default JSON (a backup) */
  /** A file is text (a backup, a CSV) or bytes (a PDF, DL-110) */
  save(
    file: { readonly name: string; readonly type?: string } & (
      { readonly text: string } | { readonly bytes: Uint8Array }
    ),
  ): Promise<'shared' | 'downloaded' | 'cancelled'>;
}

/**
 * The bundled reference foods (ADR 0005, NUT-8). Loaded on the first search, not with the app; read-only.
 */
export interface ReferenceCatalog {
  /** Rejects when the file is missing or invalid */
  load(): Promise<ReferenceSet>;
}

/** Reads the text lines of plan page images on the device (ADR 0004, IMP-8). */
export interface OcrEngine {
  /** Recorded in the plan version, so a result can be traced to the engine that produced it */
  readonly version: string;
  /** Lines of each page, top to bottom. The first call downloads the engine and models (~7 MB). */
  readPages(
    jpegPages: readonly Uint8Array<ArrayBuffer>[],
    onProgress?: (p: { readonly page: number; readonly pages: number }) => void,
  ): Promise<{ lines: string[] }[]>;
}
