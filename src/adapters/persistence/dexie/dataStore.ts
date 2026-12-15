/** Whole-database operations for backup, restore and "delete all" (DAT-1, DAT-2, DAT-4), each one transaction. */
import type { DataStore } from '../../../application/ports';
import { STORE_NAMES, type StoreDump } from '../../../domain/backup/backup';
import type { CoolcalDb } from './db';

export function dexieDataStore(db: CoolcalDb): DataStore {
  const tables = () => STORE_NAMES.map((name) => db.table(name));

  return {
    dumpAll: () =>
      db.transaction('r', tables(), async () => {
        const dump: StoreDump = {};
        for (const name of STORE_NAMES) dump[name] = await db.table(name).toArray();
        return dump;
      }),

    // If any write fails (a duplicate key, a full disk), IndexedDB rolls back the clears too (T7).
    replaceAll: (stores) =>
      db.transaction('rw', tables(), async () => {
        for (const name of STORE_NAMES) {
          await db.table(name).clear();
          const records = stores[name];
          if (records?.length) await db.table(name).bulkAdd(records);
        }
      }),

    clearAll: () =>
      db.transaction('rw', tables(), async () => {
        for (const t of tables()) await t.clear();
      }),
  };
}
