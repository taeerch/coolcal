/** Dexie implementation of the repositories and the UnitOfWork (NFR-5: one transaction per use case). */
import type { Repositories, UnitOfWork } from '../../../application/ports';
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
    },
    meta: {
      get: async (key) => (await db.meta.get(key))?.value,
      put: async (key, value) => {
        await db.meta.put({ key, value });
      },
    },
  };
}

export function dexieUnitOfWork(db: CoolcalDb): UnitOfWork {
  const tables = [db.profile, db.settings, db.goalChanges, db.measurements, db.meta];
  const repos = repositories(db);
  return {
    read: (work) => db.transaction('r', tables, () => work(repos)),
    write: (work) => db.transaction('rw', tables, () => work(repos)),
  };
}
