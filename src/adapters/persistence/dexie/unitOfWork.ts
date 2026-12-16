/** Dexie implementation of the repositories and the UnitOfWork (NFR-5: one transaction per use case). */
import type { Repositories, UnitOfWork } from '../../../application/ports';
import Dexie from 'dexie';
import type { CoolcalDb } from './db';

function repositories(db: CoolcalDb): Repositories {
  return {
    profile: {
      get: () => db.profile.toCollection().first(),
      put: async (p) => {
        await db.profile.put(p);
      },
    },
    settings: {
      get: () => db.settings.toCollection().first(),
      put: async (s) => {
        await db.settings.put(s);
      },
    },
    goals: {
      list: () => db.goalChanges.orderBy('effectiveFrom').toArray(),
      add: async (g) => {
        await db.goalChanges.add(g);
      },
    },
    measurements: {
      add: async (m) => {
        await db.measurements.add(m);
      },
      list: () => db.measurements.toArray(),
      get: (id) => db.measurements.get(id),
      put: async (m) => {
        await db.measurements.put(m);
      },
    },
    meta: {
      get: async (key) => (await db.meta.get(key))?.value,
      put: async (key, value) => {
        await db.meta.put({ key, value });
      },
    },
    plans: {
      getPlan: (id) => db.plans.get(id),
      putPlan: async (p) => {
        await db.plans.put(p);
      },
      listPlans: () => db.plans.toArray(),
      getVersion: (id) => db.planVersions.get(id),
      putVersion: async (v) => {
        await db.planVersions.put(v);
      },
      listVersions: (planId) => db.planVersions.where('planId').equals(planId).sortBy('number'),
      listActivations: () => db.planActivations.orderBy('effectiveFrom').toArray(),
      addActivation: async (a) => {
        await db.planActivations.add(a);
      },
    },
    files: {
      add: async (f) => {
        await db.blobs.add(f);
      },
      listByVersion: async (versionId) =>
        (await db.blobs.where('planVersionId').equals(versionId).toArray()).sort(
          (a, b) => (a.page ?? 0) - (b.page ?? 0),
        ),
      deleteByVersion: async (versionId) => {
        await db.blobs.where('planVersionId').equals(versionId).delete();
      },
    },
    diary: {
      listEntries: (day) => db.diaryEntries.where('diaryDay').equals(day).sortBy('loggedAt'),
      putEntry: async (e) => {
        await db.diaryEntries.put(e);
      },
      listMealStatuses: (day) =>
        db.mealStatuses.where('[diaryDay+mealKey]').between([day, Dexie.minKey], [day, Dexie.maxKey]).toArray(),
      putMealStatus: async (st) => {
        await db.mealStatuses.put(st);
      },
    },
    foods: {
      getFood: (id) => db.foods.get(id),
      putFood: async (f) => {
        await db.foods.put(f);
      },
      listFoods: () => db.foods.toArray(),
      getProfile: (id) => db.nutritionProfiles.get(id),
      putProfile: async (p) => {
        await db.nutritionProfiles.put(p);
      },
    },
    water: {
      listDay: (day) => db.waterEntries.where('diaryDay').equals(day).toArray(),
      get: (id) => db.waterEntries.get(id),
      put: async (e) => {
        await db.waterEntries.put(e);
      },
    },
    workouts: {
      get: (day) => db.workoutDays.get(day),
      put: async (w) => {
        await db.workoutDays.put(w);
      },
    },
    coffee: {
      listDay: (day) => db.coffeeEntries.where('diaryDay').equals(day).toArray(),
      get: (id) => db.coffeeEntries.get(id),
      put: async (e) => {
        await db.coffeeEntries.put(e);
      },
    },
    days: {
      get: (day) => db.dayRecords.get(day),
      put: async (d) => {
        await db.dayRecords.put(d);
      },
    },
  };
}

export function dexieUnitOfWork(db: CoolcalDb): UnitOfWork {
  const tables = [
    db.profile,
    db.settings,
    db.goalChanges,
    db.measurements,
    db.meta,
    db.plans,
    db.planVersions,
    db.planActivations,
    db.blobs,
    db.diaryEntries,
    db.mealStatuses,
    db.foods,
    db.nutritionProfiles,
    db.waterEntries,
    db.workoutDays,
    db.coffeeEntries,
    db.dayRecords,
  ];
  const repos = repositories(db);
  return {
    // The scope functions must be `async`: only then does Dexie keep the transaction open across native
    // `await`s inside the use case. A plain arrow worked for small writes by luck and failed with large
    // page images (PrematureCommitError, DL-71).
    read: (work) => db.transaction('r', tables, async () => work(repos)),
    write: (work) => db.transaction('rw', tables, async () => work(repos)),
  };
}
