// Backup, restore and delete-all, end to end with in-memory storage and real WebCrypto (DAT-1, DAT-2, DAT-4,
// DAT-5, T7, T18). Synthetic values only.
import { describe, expect, it, vi } from 'vitest';
import { memoryStorage } from '../../adapters/persistence/memory/unitOfWork';
import { webCryptoBackup } from '../../adapters/crypto/webCryptoBackup';
import { MIN_ITERATIONS } from '../../domain/backup/envelope';
import { formatUuidV7 } from '../../domain/shared/id';
import { ChangeBus } from '../changes';
import type { Clock, FileSharing } from '../ports';
import { backupUseCases } from './backup';
import { profileUseCases } from './profile';

const day = 86_400_000;

function setup(outcome: Awaited<ReturnType<FileSharing['save']>> = 'shared') {
  let now = new Date('2027-01-05T08:00:00Z');
  const clock: Clock = { now: () => now, utcOffsetMinutes: () => 120 };
  let n = 0;
  const ids = { next: () => formatUuidV7(1_700_000_000_000 + n++, new Uint8Array(10)) };
  const { uow, data } = memoryStorage();
  const bus = new ChangeBus();
  const files = { save: vi.fn(async () => outcome) };
  const storage = { status: async () => ({ persisted: true }), request: async () => true };
  const profile = profileUseCases({ uow, clock, ids, storage, bus });
  const backup = backupUseCases({
    uow,
    data,
    crypto: webCryptoBackup(MIN_ITERATIONS),
    files,
    clock,
    bus,
    appVersion: '0.1.0',
  });
  const later = (days: number) => (now = new Date(now.getTime() + days * day));
  return { profile, backup, files, bus, data, later };
}

const onboard = (p: ReturnType<typeof setup>['profile']) =>
  p.completeOnboarding({
    units: 'metric',
    locale: 'he',
    weightDevice: 'homeScale',
    goal: 'cut',
    height: 165,
    weight: 64.2,
    waist: 78,
  });

describe('backup use cases', () => {
  it('DAT-1/DAT-2: an encrypted backup restores everything, after the user sees what it holds', async () => {
    const a = setup();
    await onboard(a.profile);
    const file = await a.backup.create('correct horse battery');
    expect(file.ok).toBe(true);
    if (!file.ok) return;
    expect(file.value.name).toBe('coolcal-backup-2027-01-05.json');
    expect(file.value.text).not.toContain('64.2');

    const b = setup();
    expect(await b.backup.open(file.value.text)).toEqual({ ok: false, error: 'needsPassphrase' });
    expect(await b.backup.open(file.value.text, 'wrong passphrase')).toEqual({
      ok: false,
      error: 'wrongPassphraseOrDamaged',
    });
    const opened = await b.backup.open(file.value.text, 'correct horse battery');
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    expect(opened.value.encrypted).toBe(true);
    expect(opened.value.summary.counts).toMatchObject({ profile: 1, settings: 1, goalChanges: 1, measurements: 2 });

    const announced = vi.fn();
    b.bus.subscribe(['settings', 'body', 'diary'], announced);
    await b.backup.restore(opened.value.doc);
    expect(announced).toHaveBeenCalledTimes(1);
    expect(await b.data.dumpAll()).toEqual(await a.data.dumpAll());
    expect((await b.profile.getAppState()).goal).toBe('cut');
  });

  it('an unencrypted backup opens without a passphrase', async () => {
    const a = setup();
    await onboard(a.profile);
    const file = await a.backup.create(null);
    if (!file.ok) throw new Error('create failed');
    expect(file.value.name).toBe('coolcal-backup-2027-01-05-UNENCRYPTED.json');
    const opened = await setup().backup.open(file.value.text);
    expect(opened.ok && opened.value.encrypted).toBe(false);
  });

  it('refuses a passphrase shorter than 8 characters', async () => {
    expect(await setup().backup.create('short')).toEqual({ ok: false, error: 'passphraseTooShort' });
  });

  it('T7: a damaged or foreign file is refused and nothing is written', async () => {
    const b = setup();
    await onboard(b.profile);
    const before = await b.data.dumpAll();
    expect(await b.backup.open('{"format":"something else"}')).toEqual({ ok: false, error: 'notABackup' });
    expect(await b.backup.open('%PDF-1.7')).toEqual({ ok: false, error: 'notJson' });
    expect(await b.backup.open('{"format":"coolcal-backup-encrypted"}', 'x')).toEqual({ ok: false, error: 'invalid' });
    expect(await b.data.dumpAll()).toEqual(before);
  });

  it('DAT-5: the reminder is due after the interval, and saving a backup resets it', async () => {
    const a = setup();
    expect(await a.backup.status()).toEqual({ due: false }); // nothing to back up before onboarding
    await onboard(a.profile);
    expect((await a.backup.status()).due).toBe(false);
    a.later(8);
    expect((await a.backup.status()).due).toBe(true);

    const file = await a.backup.create('correct horse battery');
    if (!file.ok) throw new Error('create failed');
    expect(await a.backup.save(file.value)).toBe('shared');
    expect(a.files.save).toHaveBeenCalledWith(file.value);
    expect(await a.backup.status()).toEqual({ due: false, lastBackupAt: file.value.exportedAt });
  });

  it('a cancelled share sheet does not count as a backup', async () => {
    const a = setup('cancelled');
    await onboard(a.profile);
    a.later(8);
    const file = await a.backup.create(null);
    if (!file.ok) throw new Error('create failed');
    expect(await a.backup.save(file.value)).toBe('cancelled');
    expect((await a.backup.status()).due).toBe(true);
  });

  it('DAT-4: delete all leaves no data and the app returns to onboarding', async () => {
    const a = setup();
    await onboard(a.profile);
    const announced = vi.fn();
    a.bus.subscribe(['settings'], announced);
    await a.backup.deleteAll();
    expect(announced).toHaveBeenCalled();
    expect((await a.profile.getAppState()).profile).toBeUndefined();
    const dump = await a.data.dumpAll();
    expect(Object.values(dump).every((records) => records?.length === 0)).toBe(true);
  });
});
