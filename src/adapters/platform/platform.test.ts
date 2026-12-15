import { describe, expect, it } from 'vitest';
import { isId, uuidV7Time } from '../../domain/shared/id';
import { browserStoragePersistence, cryptoIdGenerator, systemClock } from './platform';

describe('platform adapters', () => {
  it('IDs are UUIDv7 with the current time', () => {
    const fixed = { now: () => new Date(1_800_000_000_000), utcOffsetMinutes: () => 0 };
    const id = cryptoIdGenerator(fixed).next();
    expect(isId(id)).toBe(true);
    expect(uuidV7Time(id)).toBe(1_800_000_000_000);
    expect(cryptoIdGenerator(fixed).next()).not.toBe(id); // random part differs
  });

  it('the clock reports the offset east of UTC as positive', () => {
    const d = new Date();
    expect(systemClock.utcOffsetMinutes(d)).toBe(-d.getTimezoneOffset());
  });

  it('persistent storage: reports status and asks the browser', async () => {
    let persisted = false;
    const fake = {
      persisted: async () => persisted,
      persist: async () => (persisted = true),
      estimate: async () => ({ usage: 2_100_000, quota: 41_000_000_000 }),
    } as unknown as StorageManager;
    const p = browserStoragePersistence(fake);
    expect(await p.status()).toEqual({ persisted: false, usageBytes: 2_100_000, quotaBytes: 41_000_000_000 });
    expect(await p.request()).toBe(true);
    expect((await p.status()).persisted).toBe(true);
  });

  it('persistent storage: unsupported browsers are reported, not crashed on', async () => {
    const p = browserStoragePersistence({} as StorageManager);
    expect(await p.status()).toEqual({ persisted: 'unsupported' });
    expect(await p.request()).toBe('unsupported');
  });
});
