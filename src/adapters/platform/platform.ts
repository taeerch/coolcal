/** Browser implementations of the platform ports: clock, IDs, persistent storage (ARCHITECTURE §4.3). */
import type { Clock, IdGenerator, StoragePersistence } from '../../application/ports';
import { formatUuidV7 } from '../../domain/shared/id';

export const systemClock: Clock = {
  now: () => new Date(),
  // getTimezoneOffset() is minutes *behind* UTC (Israel winter: -120), so flip the sign.
  utcOffsetMinutes: (at) => -at.getTimezoneOffset(),
};

export function cryptoIdGenerator(clock: Clock = systemClock): IdGenerator {
  return {
    next: () => formatUuidV7(clock.now().getTime(), crypto.getRandomValues(new Uint8Array(10))),
  };
}

export function browserStoragePersistence(storage: StorageManager | undefined = navigator.storage): StoragePersistence {
  return {
    async status() {
      if (!storage?.persisted) return { persisted: 'unsupported' };
      const persisted = await storage.persisted();
      const estimate = storage.estimate ? await storage.estimate() : undefined;
      return {
        persisted,
        ...(estimate?.usage !== undefined && { usageBytes: estimate.usage }),
        ...(estimate?.quota !== undefined && { quotaBytes: estimate.quota }),
      };
    },
    async request() {
      if (!storage?.persist) return 'unsupported';
      return storage.persist();
    },
  };
}
