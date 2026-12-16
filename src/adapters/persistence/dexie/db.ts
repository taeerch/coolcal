/**
 * IndexedDB schema (DATA_MODEL §5, ADR 0007). Version 1 declares every store of the MVP at once (DL-55),
 * so features added later need no schema migration unless an index changes.
 * Only primary keys and indexes are listed; records can hold any other fields.
 */
import Dexie, { type Table } from 'dexie';
import type { GoalChange, Settings, UserProfile } from '../../../domain/profile/profile';
import type { WaterEntry } from '../../../domain/water/water';
import type { WorkoutDay } from '../../../domain/workout/workout';
import type { CoffeeEntry } from '../../../domain/coffee/coffee';
import type { Measurement } from '../../../domain/body/measurement';
import type { Plan, PlanActivation, PlanVersion } from '../../../domain/plan/plan';
import type { StoredFile } from '../../../domain/import/storedFile';
import type { DiaryEntry, MealStatus } from '../../../domain/diary/diary';
import type { DayRecord } from '../../../domain/diary/arrange';
import type { Food, NutritionProfile } from '../../../domain/food/food';

export interface MetaRow {
  key: string;
  value: string;
}

export const DB_NAME = 'coolcal';

export const SCHEMA_V1 = {
  profile: 'id',
  settings: 'id',
  goalChanges: 'id, effectiveFrom',
  foods: 'id, kind, origin.sourceId, *searchTokens',
  nutritionProfiles: 'id, foodId, [foodId+version]',
  foodMatchMemory: 'normalizedText',
  plans: 'id, archivedAt',
  planVersions: 'id, planId, [planId+number]',
  planActivations: 'id, effectiveFrom',
  diaryEntries: 'id, diaryDay, [diaryDay+plan.mealKey], foodId, deletedAt',
  mealStatuses: 'id, [diaryDay+mealKey]',
  dayRecords: 'diaryDay',
  measurements: 'id, [kind+device+takenAt], diaryDay',
  waterEntries: 'id, diaryDay',
  coffeeEntries: 'id, diaryDay',
  workoutPrograms: 'id, effectiveFrom',
  workoutDays: 'diaryDay',
  blobs: 'id, planVersionId',
  meta: 'key',
} as const;

export class CoolcalDb extends Dexie {
  declare profile: Table<UserProfile, string>;
  declare settings: Table<Settings, string>;
  declare goalChanges: Table<GoalChange, string>;
  declare measurements: Table<Measurement, string>;
  declare meta: Table<MetaRow, string>;
  declare plans: Table<Plan, string>;
  declare planVersions: Table<PlanVersion, string>;
  declare planActivations: Table<PlanActivation, string>;
  declare blobs: Table<StoredFile, string>;
  declare diaryEntries: Table<DiaryEntry, string>;
  declare foods: Table<Food, string>;
  declare nutritionProfiles: Table<NutritionProfile, string>;
  declare mealStatuses: Table<MealStatus, string>;
  declare waterEntries: Table<WaterEntry, string>;
  declare workoutDays: Table<WorkoutDay, string>;
  declare coffeeEntries: Table<CoffeeEntry, string>;
  declare dayRecords: Table<DayRecord, string>;

  constructor(name: string = DB_NAME) {
    super(name);
    this.version(1).stores(SCHEMA_V1);
  }
}
