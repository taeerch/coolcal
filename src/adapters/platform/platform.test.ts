import { describe, expect, it, vi } from 'vitest';
import { isId, uuidV7Time } from '../../domain/shared/id';
import { browserFileSharing, browserStoragePersistence, cryptoIdGenerator, systemClock } from './platform';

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

describe('file sharing (DAT-1, DL-61)', () => {
  const file = { name: 'coolcal-backup-2027-01-05.json', text: '{"synthetic":true}' };
  const nav = (share: () => Promise<void>, canShare = true) =>
    ({ canShare: () => canShare, share: vi.fn(share) }) as unknown as Navigator;

  it('uses the share sheet when it can take files', async () => {
    const n = nav(async () => {});
    expect(await browserFileSharing(n).save(file)).toBe('shared');
    const shared = (n.share as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as ShareData;
    expect(shared.files?.[0]?.name).toBe(file.name);
    expect(shared.files?.[0]?.type).toBe('application/json');
  });

  it('DAT-3: a CSV goes as text/csv', async () => {
    const n = nav(async () => {});
    await browserFileSharing(n).save({ name: 'report.csv', text: '\uFEFF"a"', type: 'text/csv' });
    const shared = (n.share as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as ShareData;
    expect(shared.files?.[0]?.type).toBe('text/csv');
  });

  it('closing the share sheet is reported as cancelled', async () => {
    const n = nav(async () => {
      throw new DOMException('closed', 'AbortError');
    });
    expect(await browserFileSharing(n).save(file)).toBe('cancelled');
  });

  it('falls back to a download where files cannot be shared', async () => {
    const createObjectURL = vi.fn(() => 'blob:x');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    expect(await browserFileSharing(nav(async () => {}, false)).save(file)).toBe('downloaded');
    expect(click).toHaveBeenCalledTimes(1);
    expect(createObjectURL).toHaveBeenCalled();
    click.mockRestore();
    vi.unstubAllGlobals();
  });
});
