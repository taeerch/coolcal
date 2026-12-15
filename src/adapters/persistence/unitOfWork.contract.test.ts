// The same contract for every storage adapter: what the application core may rely on (ADR 0006, NFR-5).
// Dexie runs on fake-indexeddb here; on the iPhone it runs on Safari's IndexedDB.
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import type { UnitOfWork } from '../../application/ports';
import type { GoalChange, Settings, UserProfile } from '../../domain/profile/profile';
import type { Id } from '../../domain/shared/id';
import type { Instant } from '../../domain/shared/instant';
import type { DiaryDay } from '../../domain/shared/diaryDay';
import { CoolcalDb } from './dexie/db';
import { dexieUnitOfWork } from './dexie/unitOfWork';
import { memoryUnitOfWork } from './memory/unitOfWork';

const at = '2027-01-05T07:12:00.000Z' as Instant;
const id = (n: number) => `0190a000-0000-7000-8000-${String(n).padStart(12, '0')}` as Id;
const meta = (n: number) => ({ id: id(n), userId: id(0), createdAt: at, updatedAt: at });
const profile: UserProfile = {
  ...meta(1),
  units: 'metric',
  locale: 'he',
  weekStart: 0,
  dayStartHour: 4,
  heightCm: 170,
};
const settings: Settings = {
  ...meta(2),
  waterGlassMl: 250,
  backupReminderDays: 7,
  coffeeCountsAsWater: false,
  weighInIntervalDays: 7,
  secaIntervalDays: 14,
};
const goal = (n: number, day: string): GoalChange => ({ ...meta(n), goal: 'cut', effectiveFrom: day as DiaryDay });

let dbs: CoolcalDb[] = [];
afterEach(async () => {
  for (const db of dbs) {
    db.close();
    await db.delete();
  }
  dbs = [];
});

const adapters: [string, () => UnitOfWork][] = [
  ['memory', () => memoryUnitOfWork()],
  [
    'dexie',
    () => {
      const db = new CoolcalDb(`test-${crypto.randomUUID()}`);
      dbs.push(db);
      return dexieUnitOfWork(db);
    },
  ],
];

describe.each(adapters)('UnitOfWork contract: %s', (_name, make) => {
  it('starts empty', async () => {
    const uow = make();
    const state = await uow.read(async (r) => ({
      p: await r.profile.get(),
      s: await r.settings.get(),
      g: await r.goals.list(),
    }));
    expect(state).toEqual({ p: undefined, s: undefined, g: [] });
  });

  it('a committed write is visible to later reads', async () => {
    const uow = make();
    await uow.write(async (r) => {
      await r.profile.put(profile);
      await r.settings.put(settings);
      await r.meta.put('userId', id(0));
    });
    expect(await uow.read((r) => r.profile.get())).toEqual(profile);
    expect(await uow.read((r) => r.settings.get())).toEqual(settings);
    expect(await uow.read((r) => r.meta.get('userId'))).toBe(id(0));
  });

  it('NFR-5: if anything fails inside a write, nothing from it is kept', async () => {
    const uow = make();
    await expect(
      uow.write(async (r) => {
        await r.profile.put(profile);
        await r.goals.add(goal(3, '2027-01-05'));
        throw new Error('crash in the middle');
      }),
    ).rejects.toThrow('crash in the middle');
    expect(await uow.read((r) => r.profile.get())).toBeUndefined();
    expect(await uow.read((r) => r.goals.list())).toEqual([]);
  });

  it('adding the same id twice fails (append-only records)', async () => {
    const uow = make();
    await uow.write((r) => r.goals.add(goal(3, '2027-01-05')));
    await expect(uow.write((r) => r.goals.add(goal(3, '2027-01-06')))).rejects.toThrow();
    expect(await uow.read((r) => r.goals.list())).toHaveLength(1);
  });

  it('goal changes come back ordered by effective date', async () => {
    const uow = make();
    await uow.write(async (r) => {
      await r.goals.add(goal(4, '2027-02-01'));
      await r.goals.add(goal(5, '2027-01-01'));
    });
    expect((await uow.read((r) => r.goals.list())).map((g) => g.effectiveFrom)).toEqual(['2027-01-01', '2027-02-01']);
  });

  it('overlapping transactions both complete', async () => {
    const uow = make();
    await Promise.all([uow.write((r) => r.profile.put(profile)), uow.read((r) => r.settings.get())]);
    expect(await uow.read((r) => r.profile.get())).toEqual(profile);
  });

  it('a read transaction refuses to write', async () => {
    const uow = make();
    await expect(uow.read((r) => r.profile.put(profile))).rejects.toThrow();
  });
});

describe('Dexie schema v1 (DATA_MODEL §5, DL-55)', () => {
  it('creates every MVP store', async () => {
    const db = new CoolcalDb(`test-${crypto.randomUUID()}`);
    dbs.push(db);
    await db.open();
    expect(db.tables.map((t) => t.name).sort()).toEqual(
      [
        'blobs',
        'coffeeEntries',
        'dayRecords',
        'diaryEntries',
        'foodMatchMemory',
        'foods',
        'goalChanges',
        'mealStatuses',
        'measurements',
        'meta',
        'nutritionProfiles',
        'planActivations',
        'planVersions',
        'plans',
        'profile',
        'settings',
        'waterEntries',
        'workoutDays',
        'workoutPrograms',
      ].sort(),
    );
  });
});
