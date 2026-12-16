// Backup format and validation (DAT-1, DAT-2, DAT-5, T7, T18). All records are synthetic.
/* eslint-disable @typescript-eslint/no-explicit-any -- these tests corrupt parsed JSON on purpose; a typed view would hide what is broken */
import { describe, expect, it } from 'vitest';
import type { Instant } from '../shared/instant';
import {
  BACKUP_STORE_NAMES,
  FORMAT_VERSION,
  backupDue,
  backupFileName,
  buildBackup,
  parseBackup,
  type StoreDump,
} from './backup';
import { MAX_ITERATIONS, passphraseStrength, readBackupFile } from './envelope';

const at = '2027-01-05T07:12:00.000Z' as Instant;
const id = (n: number) => `0190a000-0000-7000-8000-${String(n).padStart(12, '0')}`;
const meta = (n: number) => ({ id: id(n), userId: id(0), createdAt: at, updatedAt: at });

const dump: StoreDump = {
  profile: [{ ...meta(1), units: 'metric', locale: 'he', weekStart: 0, dayStartHour: 4, heightCm: 170 }],
  settings: [
    {
      ...meta(2),
      waterGlassMl: 250,
      backupReminderDays: 7,
      coffeeCountsAsWater: false,
      weighInIntervalDays: 7,
      secaIntervalDays: 14,
    },
  ],
  goalChanges: [{ ...meta(3), goal: 'cut', effectiveFrom: '2027-01-05' }],
  measurements: [{ ...meta(4), takenAt: at, diaryDay: '2027-01-05', kind: 'weight', value: 70.5, device: 'homeScale' }],
  meta: [{ key: 'userId', value: id(0) }],
  // A store whose feature is not built yet: any record with its key
  workoutPrograms: [{ id: id(5), name: 'synthetic program', anything: { nested: true } }],
  waterEntries: [{ ...meta(6), diaryDay: '2027-01-05', at, ml: 250 }],
  // A day ticked before A/B (DL-108) and a day of workout B (DL-114)
  workoutDays: [
    { ...meta(7), diaryDay: '2027-01-05', value: 'workout' },
    { ...meta(40), diaryDay: '2027-01-06', value: 'B' },
  ],
  dayRecords: [
    { ...meta(41), diaryDay: '2027-01-05', moves: [{ componentKey: 'c1', fromMealKey: 'm1', toMealKey: 'm2' }] },
  ],
  coffeeEntries: [
    { ...meta(8), diaryDay: '2027-01-05', at, typeId: 'black', name: 'synthetic', sizeMl: 200, additions: [] },
  ],
  foods: [
    {
      ...meta(10),
      names: { he: 'synthetic drink' },
      kind: 'custom',
      origin: { source: 'label' },
      currentProfileId: id(11),
      searchTokens: ['synthetic', 'drink'],
    },
  ],
  nutritionProfiles: [
    {
      ...meta(11),
      foodId: id(10),
      version: 1,
      basis: { quantity: 100, unit: 'ml' },
      state: 'asSold',
      ediblePortion: true,
      nutrients: { energyKcal: 55, protein: 9, carbohydrate: null },
      servings: [{ label: 'bottle', amount: 250 }],
      capturedAt: at,
    },
  ],
  diaryEntries: [
    {
      ...meta(7),
      diaryDay: '2027-01-05',
      loggedAt: at,
      tzOffsetMin: 120,
      kind: 'planned',
      plan: { versionId: id(8), templateKey: 't', mealKey: 'm', componentKey: 'c', optionKey: 'o', partIndex: 0 },
      foodName: 'synthetic bread',
      prescribed: {
        kind: 'amount',
        amount: { kind: 'range', min: 2, max: 3 },
        unit: { kind: 'piece', label: 'slices' },
      },
      actual: {
        quantity: { kind: 'amount', amount: { kind: 'exact', value: 2 }, unit: { kind: 'piece', label: 'slices' } },
      },
      nutrients: { energyKcal: null },
    },
    {
      ...meta(9),
      diaryDay: '2027-01-05',
      loggedAt: at,
      tzOffsetMin: 120,
      kind: 'eatenOut',
      plan: { versionId: id(8), templateKey: 't', mealKey: 'lunch' },
      foodName: 'Lunch',
      actual: { quantity: { kind: 'unquantified' } },
      nutrients: {},
    },
  ],
  mealStatuses: [{ ...meta(10), diaryDay: '2027-01-05', planVersionId: id(8), mealKey: 'dinner', status: 'skipped' }],
  blobs: [{ id: id(6), bytes: 'not exported yet' }],
};

const text = (stores: StoreDump = dump) => JSON.stringify(buildBackup(stores, at, '0.1.0'));
const edit = (change: (doc: Record<string, any>) => void) => {
  const doc = JSON.parse(text());
  change(doc);
  return JSON.stringify(doc);
};

describe('buildBackup (DAT-1)', () => {
  it('holds every store except blobs, with empty lists for stores without records', () => {
    const doc = buildBackup(dump, at, '0.1.0');
    expect(Object.keys(doc.stores).sort()).toEqual([...BACKUP_STORE_NAMES].sort());
    expect(doc.stores.blobs).toBeUndefined();
    expect(doc.stores.dayRecords).toEqual(dump.dayRecords);
    expect(buildBackup({}, at, '0.1.0').stores.dayRecords).toEqual([]);
    expect(doc).toMatchObject({
      format: 'coolcal-backup',
      formatVersion: FORMAT_VERSION,
      exportedAt: at,
      includesFiles: false,
    });
  });
});

describe('parseBackup (DAT-2, T7)', () => {
  it('reads back what was written, with a summary for the confirmation screen (T18)', () => {
    const r = parseBackup(text());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.doc.stores.profile).toEqual(dump.profile);
    expect(r.value.doc.stores.workoutPrograms).toEqual(dump.workoutPrograms);
    expect(r.value.doc.stores.waterEntries).toEqual(dump.waterEntries);
    expect(r.value.doc.stores.foods).toEqual(dump.foods);
    expect(r.value.doc.stores.nutritionProfiles).toEqual(dump.nutritionProfiles);
    expect(r.value.summary).toMatchObject({ exportedAt: at, appVersion: '0.1.0' });
    expect(r.value.summary.counts).toMatchObject({
      profile: 1,
      goalChanges: 1,
      measurements: 1,
      foods: 1,
      nutritionProfiles: 1,
      waterEntries: 1,
      workoutPrograms: 1,
      diaryEntries: 2,
      mealStatuses: 1,
      dayRecords: 1,
      workoutDays: 2,
    });
    expect(r.value.doc.stores.diaryEntries).toEqual(dump.diaryEntries);
  });

  it.each([
    ['tooLarge', () => parseBackup(text(), 100)],
    ['notJson', () => parseBackup('{ not json')],
    ['notABackup', () => parseBackup(JSON.stringify({ hello: 'world' }))],
    ['notABackup', () => parseBackup('null')],
    ['newerVersion', () => parseBackup(edit((d) => (d.formatVersion = FORMAT_VERSION + 1)))],
  ])('refuses: %s', (problem, run) => {
    expect(run()).toEqual({ ok: false, error: problem });
  });

  it.each([
    ['an extra field in a known record', (d: any) => (d.stores.profile[0].isAdmin = true)],
    ['a bad id', (d: any) => (d.stores.goalChanges[0].id = 'x')],
    ['a bad date', (d: any) => (d.stores.goalChanges[0].effectiveFrom = '2027-13-01')],
    ['a negative measurement', (d: any) => (d.stores.measurements[0].value = -1)],
    ['a number as text', (d: any) => (d.stores.settings[0].waterGlassMl = '250')],
    ['an unknown store', (d: any) => (d.stores.extra = [])],
    ['blobs, which the format does not carry yet', (d: any) => (d.stores.blobs = [])],
    ['a record of a later feature without its key', (d: any) => d.stores.workoutPrograms.push({ name: 'no id' })],
    ['a store that is not a list', (d: any) => (d.stores.workoutPrograms = {})],
    ['a drink of an impossible size (HYD-2)', (d: any) => (d.stores.waterEntries[0].ml = 99999)],
    ['a drink with a field it does not have', (d: any) => (d.stores.waterEntries[0].note = 'x')],
    ['a workout day of an unknown kind (DL-108)', (d: any) => (d.stores.workoutDays[0].value = 'yoga')],
    ['a workout C (DL-114)', (d: any) => (d.stores.workoutDays[1].value = 'C')],
    ['a moved item with no meal (DL-113)', (d: any) => (d.stores.dayRecords[0].moves[0].toMealKey = '')],
    ['a day record with a field it does not have', (d: any) => (d.stores.dayRecords[0].note = 'x')],
    ['a cup of an impossible size (DL-111)', (d: any) => (d.stores.coffeeEntries[0].sizeMl = 5000)],
    [
      'a coffee type with no name (DL-111)',
      (d: any) => (d.stores.settings[0].coffeeTypes = [{ id: 'x', name: '', sizeMl: 200, additions: [] }]),
    ],
    ['an extra top-level field', (d: any) => (d.extra = 1)],
    ['a missing exportedAt', (d: any) => delete d.exportedAt],
    ['an extra field in a diary entry', (d: any) => (d.stores.diaryEntries[0].admin = true)],
    ['a nutrient written as text', (d: any) => (d.stores.diaryEntries[0].nutrients.energyKcal = '100')],
    ['an unknown entry kind', (d: any) => (d.stores.diaryEntries[0].kind = 'other')],
    ['a skip that is not "skipped"', (d: any) => (d.stores.mealStatuses[0].status = 'done')],
    ['a negative nutrient on a label', (d: any) => (d.stores.nutritionProfiles[0].nutrients.protein = -1)],
    ['a unit of no size', (d: any) => (d.stores.nutritionProfiles[0].servings[0].amount = 0)],
    ['an extra field in a food', (d: any) => (d.stores.foods[0].price = 3)],
  ])('refuses as invalid: %s', (_what, change) => {
    expect(parseBackup(edit(change))).toEqual({ ok: false, error: 'invalid' });
  });

  it('refuses two records with the same key', () => {
    const r = parseBackup(edit((d) => d.stores.goalChanges.push({ ...d.stores.goalChanges[0] })));
    expect(r).toEqual({ ok: false, error: 'duplicateKeys' });
  });

  it('accepts a backup from a fresh install with no records', () => {
    expect(parseBackup(text({})).ok).toBe(true);
  });
});

describe('backupDue (DAT-5)', () => {
  const day = 86_400_000;
  const now = new Date(Date.parse(at) + 10 * day);
  it('counts from the last backup, or from the start of use if there was none', () => {
    expect(backupDue(undefined, at, now, 7)).toBe(true);
    expect(backupDue(undefined, at, now, 14)).toBe(false);
    expect(backupDue(new Date(now.getTime() - 3 * day).toISOString() as Instant, at, now, 7)).toBe(false);
    expect(backupDue(new Date(now.getTime() - 8 * day).toISOString() as Instant, at, now, 7)).toBe(true);
  });
  it('is not due when there is nothing to back up', () => {
    expect(backupDue(undefined, undefined, now, 7)).toBe(false);
  });
});

describe('backupFileName', () => {
  it('names the date and marks unencrypted files', () => {
    expect(backupFileName(at, true)).toBe('coolcal-backup-2027-01-05.json');
    expect(backupFileName(at, false)).toBe('coolcal-backup-2027-01-05-UNENCRYPTED.json');
  });
});

describe('encrypted envelope (ADR 0008, T7)', () => {
  const envelope = {
    format: 'coolcal-backup-encrypted',
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: 600_000, salt: 'c2FsdHNhbHRzYWx0c2FsdA==' },
    cipher: { name: 'AES-GCM', iv: 'aXZpdml2aXZpdml2' },
    ciphertext: 'Y2lwaGVy',
  };

  it('tells an encrypted file from a plain one', () => {
    expect(readBackupFile(JSON.stringify(envelope))).toEqual({ ok: true, value: { kind: 'encrypted', envelope } });
    expect(readBackupFile(text())).toEqual({ ok: true, value: { kind: 'plain', text: text() } });
  });

  it.each([
    ['too many iterations (would freeze the phone)', { kdf: { ...envelope.kdf, iterations: MAX_ITERATIONS + 1 } }],
    ['too few iterations', { kdf: { ...envelope.kdf, iterations: 1000 } }],
    ['another hash', { kdf: { ...envelope.kdf, hash: 'SHA-1' } }],
    ['another cipher', { cipher: { name: 'AES-CBC', iv: envelope.cipher.iv } }],
    ['ciphertext that is not base64', { ciphertext: 'not base64!' }],
    ['an extra field', { note: 'x' }],
  ])('refuses an envelope with %s', (_what, change) => {
    expect(readBackupFile(JSON.stringify({ ...envelope, ...change }))).toEqual({ ok: false, error: 'invalid' });
  });

  it('refuses a file that is too large or not JSON', () => {
    expect(readBackupFile(JSON.stringify(envelope), 10)).toEqual({ ok: false, error: 'tooLarge' });
    expect(readBackupFile('<html>')).toEqual({ ok: false, error: 'notJson' });
  });
});

describe('passphraseStrength', () => {
  it.each([
    ['', 'tooShort'],
    ['abc1234', 'tooShort'],
    ['abcd1234', 'weak'],
    ['aaaaaaaaaaaaaaaa', 'weak'],
    ['correct horse battery', 'ok'],
    ['סיסמה ארוכה מאוד', 'ok'],
  ])('%j → %s', (passphrase, expected) => {
    expect(passphraseStrength(passphrase)).toBe(expected);
  });
});
