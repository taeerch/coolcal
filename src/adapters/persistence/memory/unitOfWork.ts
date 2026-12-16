/**
 * In-memory storage for tests (ARCHITECTURE §4.1). It behaves like the Dexie adapter, including the
 * all-or-nothing rule: if a write throws, every change made inside it is rolled back.
 * Every store is a map from primary key to record, keyed by the same list as the Dexie schema (STORES).
 */
import type { DataStore, Repositories, UnitOfWork } from '../../../application/ports';
import type { GoalChange, Settings, UserProfile } from '../../../domain/profile/profile';
import type { Measurement } from '../../../domain/body/measurement';
import type { Plan, PlanActivation, PlanVersion } from '../../../domain/plan/plan';
import type { StoredFile } from '../../../domain/import/storedFile';
import type { DiaryEntry, MealStatus } from '../../../domain/diary/diary';
import type { DayRecord } from '../../../domain/diary/arrange';
import type { WaterEntry } from '../../../domain/water/water';
import type { WorkoutDay } from '../../../domain/workout/workout';
import type { CoffeeEntry } from '../../../domain/coffee/coffee';
import type { Food, NutritionProfile } from '../../../domain/food/food';
import { STORES, STORE_NAMES, type StoreDump, type StoreName } from '../../../domain/backup/backup';

type State = Record<StoreName, Map<string, unknown>>;

const copy = <T>(v: T): T => structuredClone(v);
const emptyState = (): State => Object.fromEntries(STORE_NAMES.map((s) => [s, new Map()])) as State;
const keyOf = (store: StoreName, record: unknown) => (record as Record<string, string>)[STORES[store]] as string;

export interface MemoryStorage {
  readonly uow: UnitOfWork;
  readonly data: DataStore;
}

export function memoryStorage(): MemoryStorage {
  let state = emptyState();
  // Transactions run one after another, like a single IndexedDB connection with overlapping scopes.
  let queue: Promise<unknown> = Promise.resolve();

  const reposFor = (s: State, writable: boolean): Repositories => {
    const guard = () => {
      if (!writable) throw new Error('write inside a read transaction');
    };
    const all = <T>(store: StoreName) => copy([...s[store].values()] as T[]);
    const put = (store: StoreName, record: unknown) => {
      guard();
      s[store].set(keyOf(store, record), copy(record));
    };
    const add = (store: StoreName, record: unknown) => {
      if (s[store].has(keyOf(store, record))) throw new Error('duplicate key');
      put(store, record);
    };
    return {
      profile: {
        get: async () => all<UserProfile>('profile')[0],
        put: async (p) => put('profile', p),
      },
      settings: {
        get: async () => all<Settings>('settings')[0],
        put: async (v) => put('settings', v),
      },
      goals: {
        list: async () => all<GoalChange>('goalChanges').sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom)),
        add: async (g) => add('goalChanges', g),
      },
      measurements: {
        add: async (m) => add('measurements', m),
        list: async () => all<Measurement>('measurements'),
        get: async (id) => all<Measurement>('measurements').find((m) => m.id === id),
        put: async (m) => put('measurements', m),
      },
      meta: {
        get: async (k) => (s.meta.get(k) as { value: string } | undefined)?.value,
        put: async (key, value) => put('meta', { key, value }),
      },
      plans: {
        getPlan: async (id) => all<Plan>('plans').find((p) => p.id === id),
        putPlan: async (p) => put('plans', p),
        listPlans: async () => all<Plan>('plans'),
        getVersion: async (id) => all<PlanVersion>('planVersions').find((v) => v.id === id),
        putVersion: async (v) => put('planVersions', v),
        listVersions: async (planId) =>
          all<PlanVersion>('planVersions')
            .filter((v) => v.planId === planId)
            .sort((a, b) => a.number - b.number),
        listActivations: async () =>
          all<PlanActivation>('planActivations').sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom)),
        addActivation: async (a) => add('planActivations', a),
      },
      files: {
        add: async (f) => add('blobs', f),
        listByVersion: async (versionId) =>
          all<StoredFile>('blobs')
            .filter((f) => f.planVersionId === versionId)
            .sort((a, b) => (a.page ?? 0) - (b.page ?? 0)),
        deleteByVersion: async (versionId) => {
          guard();
          for (const [key, f] of s.blobs) if ((f as StoredFile).planVersionId === versionId) s.blobs.delete(key);
        },
      },
      diary: {
        listEntries: async (day) =>
          all<DiaryEntry>('diaryEntries')
            .filter((e) => e.diaryDay === day)
            .sort((a, b) => a.loggedAt.localeCompare(b.loggedAt)),
        putEntry: async (e) => put('diaryEntries', e),
        listMealStatuses: async (day) => all<MealStatus>('mealStatuses').filter((m) => m.diaryDay === day),
        putMealStatus: async (m) => put('mealStatuses', m),
      },
      foods: {
        getFood: async (id) => all<Food>('foods').find((f) => f.id === id),
        putFood: async (f) => put('foods', f),
        listFoods: async () => all<Food>('foods'),
        getProfile: async (id) => all<NutritionProfile>('nutritionProfiles').find((p) => p.id === id),
        putProfile: async (p) => put('nutritionProfiles', p),
      },
      water: {
        listDay: async (day) => all<WaterEntry>('waterEntries').filter((e) => e.diaryDay === day),
        get: async (id) => all<WaterEntry>('waterEntries').find((e) => e.id === id),
        put: async (e) => put('waterEntries', e),
      },
      workouts: {
        get: async (day) => copy(s.workoutDays.get(day) as WorkoutDay | undefined),
        put: async (w) => put('workoutDays', w),
      },
      coffee: {
        listDay: async (day) => all<CoffeeEntry>('coffeeEntries').filter((e) => e.diaryDay === day),
        get: async (id) => all<CoffeeEntry>('coffeeEntries').find((e) => e.id === id),
        put: async (e) => put('coffeeEntries', e),
      },
      days: {
        get: async (day) => copy(s.dayRecords.get(day) as DayRecord | undefined),
        put: async (d) => put('dayRecords', d),
      },
    };
  };

  const run = <T>(work: (draft: State) => Promise<T>, writable: boolean): Promise<T> => {
    const next = queue.then(async () => {
      const draft = copy(state);
      const result = await work(draft);
      if (writable) state = draft;
      return result;
    });
    queue = next.catch(() => undefined);
    return next;
  };

  const fill = (draft: State, stores: StoreDump) => {
    for (const name of STORE_NAMES) {
      draft[name].clear();
      for (const record of stores[name] ?? []) {
        const key = keyOf(name, record);
        if (draft[name].has(key)) throw new Error('duplicate key');
        draft[name].set(key, copy(record));
      }
    }
  };

  return {
    uow: {
      read: (work) => run((d) => work(reposFor(d, false)), false),
      write: (work) => run((d) => work(reposFor(d, true)), true),
    },
    data: {
      dumpAll: () => run(async (d) => Object.fromEntries(STORE_NAMES.map((n) => [n, [...d[n].values()]])), false),
      replaceAll: (stores) => run(async (d) => fill(d, stores), true),
      clearAll: () => run(async (d) => fill(d, {}), true),
    },
  };
}

/** Repositories only, for tests that do not need whole-database operations. */
export const memoryUnitOfWork = (): UnitOfWork => memoryStorage().uow;
