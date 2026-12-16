/** Browser implementations of the platform ports: clock, IDs, persistent storage, files (ARCHITECTURE §4.3). */
import type { Clock, FileSharing, IdGenerator, StoragePersistence } from '../../application/ports';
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

/**
 * The share sheet where it can take files (iPhone: Save to Files, iCloud Drive, Mail), otherwise a download.
 * The File is built before any await so the share call stays inside the tap that started it (DL-61).
 */
export function browserFileSharing(nav: Navigator = navigator, doc: Document = document): FileSharing {
  return {
    async save(saved) {
      const { name, type = 'application/json' } = saved;
      const file = new File(['text' in saved ? saved.text : (saved.bytes as Uint8Array<ArrayBuffer>)], name, { type });
      if (nav.canShare?.({ files: [file] })) {
        try {
          await nav.share({ files: [file] });
          return 'shared';
        } catch (e) {
          if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
          // Anything else (for example the tap expired): fall back to a download below.
        }
      }
      const url = URL.createObjectURL(file);
      const a = doc.createElement('a');
      a.href = url;
      a.download = name;
      doc.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      return 'downloaded';
    },
  };
}
