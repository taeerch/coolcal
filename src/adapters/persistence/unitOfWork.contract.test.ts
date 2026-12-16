// The same contract for every storage adapter: what the application core may rely on (ADR 0006, NFR-5).
// Dexie runs on fake-indexeddb here; on the iPhone it runs on Safari's IndexedDB.
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import type { WaterEntry } from '../../domain/water/water';
import type { WorkoutDay } from '../../domain/workout/workout';
import type { DayRecord } from '../../domain/diary/arrange';
import type { CoffeeEntry } from '../../domain/coffee/coffee';
import type { Measurement } from '../../domain/body/measurement';
import type { DataStore, UnitOfWork } from '../../application/ports';
import { STORES, STORE_NAMES } from '../../domain/backup/backup';
import type { GoalChange, Settings, UserProfile } from '../../domain/profile/profile';
import type { Id } from '../../domain/shared/id';
import type { Instant } from '../../domain/shared/instant';
import type { DiaryDay } from '../../domain/shared/diaryDay';
import { CoolcalDb } from './dexie/db';
import { dexieUnitOfWork } from './dexie/unitOfWork';
import { dexieDataStore } from './dexie/dataStore';
import { memoryStorage } from './memory/unitOfWork';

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

type Storage = { uow: UnitOfWork; data: DataStore };
const storages: [string, () => Storage][] = [
  ['memory', () => memoryStorage()],
  [
    'dexie',
    () => {
      const db = new CoolcalDb(`test-${crypto.randomUUID()}`);
      dbs.push(db);
      return { uow: dexieUnitOfWork(db), data: dexieDataStore(db) };
    },
  ],
];
const adapters = storages.map(([name, make]): [string, () => UnitOfWork] => [name, () => make().uow]);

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

  it('measurements: by id, a changed value and a soft delete kept (BOD-5)', async () => {
    const uow = make();
    const weight = (n: number, value: number) =>
      ({ ...meta(n), takenAt: at, diaryDay: '2027-01-05', kind: 'weight', value, device: 'seca' }) as Measurement;
    await uow.write(async (r) => {
      await r.measurements.add(weight(81, 80));
      await r.measurements.add(weight(82, 79));
      await r.measurements.put({ ...weight(81, 80), value: 81 });
      await r.measurements.put({ ...weight(82, 79), deletedAt: at });
    });
    const list = await uow.read((r) => r.measurements.list());
    expect(list.map((m) => [m.value, m.deletedAt !== undefined]).sort()).toEqual([
      [79, true],
      [81, false],
    ]);
    expect((await uow.read((r) => r.measurements.get(id(81))))?.value).toBe(81);
    expect(await uow.read((r) => r.measurements.get(id(83)))).toBeUndefined();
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

  it('plans: versions by plan in number order, activations by date', async () => {
    const uow = make();
    const plan = { ...meta(30), name: 'synthetic' };
    const version = (n: number, num: number) => ({
      ...meta(n),
      planId: id(30),
      number: num,
      status: 'draft' as const,
      source: { kind: 'manual' as const },
      instructions: [],
      targets: {},
      dayTemplates: [],
    });
    const activation = (n: number, day: string) => ({
      ...meta(n),
      planVersionId: id(31),
      effectiveFrom: day as DiaryDay,
    });
    await uow.write(async (r) => {
      await r.plans.putPlan(plan);
      await r.plans.putVersion(version(32, 2));
      await r.plans.putVersion(version(31, 1));
      await r.plans.addActivation(activation(41, '2027-02-01'));
      await r.plans.addActivation(activation(40, '2027-01-01'));
    });
    const got = await uow.read(async (r) => ({
      plan: await r.plans.getPlan(id(30)),
      versions: (await r.plans.listVersions(id(30))).map((v) => v.number),
      other: await r.plans.listVersions(id(99)),
      days: (await r.plans.listActivations()).map((a) => a.effectiveFrom),
    }));
    expect(got).toEqual({ plan, versions: [1, 2], other: [], days: ['2027-01-01', '2027-02-01'] });
  });

  it('files: page images by version in page order, deleted with their version (IMP-5)', async () => {
    const uow = make();
    const file = (n: number, version: number, page: number) => ({
      ...meta(n),
      kind: 'pageImage' as const,
      mime: 'image/jpeg',
      bytes: new Uint8Array([page, 1, 2]),
      planVersionId: id(version),
      page,
    });
    await uow.write(async (r) => {
      await r.files.add(file(52, 31, 2));
      await r.files.add(file(51, 31, 1));
      await r.files.add(file(53, 32, 1));
    });
    const pages = (v: number) =>
      uow.read(async (r) => (await r.files.listByVersion(id(v))).map((f) => [f.page, Array.from(f.bytes)]));
    expect(await pages(31)).toEqual([
      [1, [1, 1, 2]],
      [2, [2, 1, 2]],
    ]);
    await uow.write((r) => r.files.deleteByVersion(id(31)));
    expect(await pages(31)).toEqual([]);
    expect(await pages(32)).toHaveLength(1);
  });

  it('diary: entries and skips by day, entries in the order they were logged (CHK-1)', async () => {
    const uow = make();
    const entry = (n: number, day: string, loggedAt: string) => ({
      ...meta(n),
      diaryDay: day as DiaryDay,
      loggedAt: loggedAt as Instant,
      tzOffsetMin: 120,
      kind: 'planned' as const,
      foodName: `synthetic ${n}`,
      actual: { quantity: { kind: 'unlimited' as const } },
      nutrients: {},
    });
    const skip = (n: number, day: string, mealKey: string) => ({
      ...meta(n),
      diaryDay: day as DiaryDay,
      planVersionId: id(31),
      mealKey,
      status: 'skipped' as const,
    });
    await uow.write(async (r) => {
      await r.diary.putEntry(entry(61, '2027-01-05', '2027-01-05T09:00:00.000Z'));
      await r.diary.putEntry(entry(62, '2027-01-05', '2027-01-05T07:00:00.000Z'));
      await r.diary.putEntry(entry(63, '2027-01-04', '2027-01-04T07:00:00.000Z'));
      await r.diary.putMealStatus(skip(71, '2027-01-05', 'lunch'));
      await r.diary.putMealStatus(skip(72, '2027-01-04', 'lunch'));
    });
    const day = '2027-01-05' as DiaryDay;
    expect((await uow.read((r) => r.diary.listEntries(day))).map((e) => e.foodName)).toEqual([
      'synthetic 62',
      'synthetic 61',
    ]);
    expect((await uow.read((r) => r.diary.listMealStatuses(day))).map((s) => s.id)).toEqual([id(71)]);
    // put replaces: a soft delete is a put with deletedAt.
    await uow.write((r) => r.diary.putEntry({ ...entry(61, '2027-01-05', '2027-01-05T09:00:00.000Z'), deletedAt: at }));
    expect((await uow.read((r) => r.diary.listEntries(day))).find((e) => e.id === id(61))?.deletedAt).toBe(at);
  });

  it('water: drinks of a day, by id, soft delete kept (HYD-1, HYD-2)', async () => {
    const uow = make();
    const drink = (n: number, diaryDay: string, ml: number) => ({ ...meta(n), diaryDay, at, ml }) as WaterEntry;
    await uow.write(async (r) => {
      await r.water.put(drink(91, '2027-01-05', 250));
      await r.water.put(drink(92, '2027-01-05', 500));
      await r.water.put(drink(93, '2027-01-06', 250));
      await r.water.put({ ...drink(91, '2027-01-05', 250), deletedAt: at });
    });
    const day = await uow.read((r) => r.water.listDay('2027-01-05' as WaterEntry['diaryDay']));
    expect(day.map((e) => [e.ml, e.deletedAt !== undefined]).sort()).toEqual([
      [250, true],
      [500, false],
    ]);
    expect((await uow.read((r) => r.water.get(id(93))))?.diaryDay).toBe('2027-01-06');
    expect(await uow.read((r) => r.water.get(id(94)))).toBeUndefined();
  });

  it('coffee: cups of a day, by id, a soft delete kept (COF-1, DL-111)', async () => {
    const uow = make();
    const cup = (n: number, diaryDay: string): CoffeeEntry =>
      ({
        ...meta(n),
        diaryDay,
        at,
        typeId: 'black',
        name: 'synthetic',
        sizeMl: 200,
        additions: [],
      }) as unknown as CoffeeEntry;
    await uow.write(async (r) => {
      await r.coffee.put(cup(97, '2027-01-05'));
      await r.coffee.put(cup(98, '2027-01-06'));
      await r.coffee.put({ ...cup(97, '2027-01-05'), deletedAt: at });
    });
    const day = await uow.read((r) => r.coffee.listDay('2027-01-05' as CoffeeEntry['diaryDay']));
    expect(day.map((c) => [c.id, c.deletedAt])).toEqual([[id(97), at]]);
    expect((await uow.read((r) => r.coffee.get(id(98))))?.diaryDay).toBe('2027-01-06');
  });

  it('workouts: one record per day, by day, a soft delete kept (WRK-2, DL-108)', async () => {
    const uow = make();
    const day = (d: string) => d as WorkoutDay['diaryDay'];
    const record = (n: number, d: string): WorkoutDay => ({ ...meta(n), diaryDay: day(d), value: 'A' });
    await uow.write(async (r) => {
      await r.workouts.put(record(95, '2027-01-05'));
      await r.workouts.put(record(96, '2027-01-06'));
      await r.workouts.put({ ...record(95, '2027-01-05'), deletedAt: at });
    });
    expect(await uow.read((r) => r.workouts.get(day('2027-01-05')))).toMatchObject({ id: id(95), deletedAt: at });
    expect((await uow.read((r) => r.workouts.get(day('2027-01-06'))))?.id).toBe(id(96));
    expect(await uow.read((r) => r.workouts.get(day('2027-01-07')))).toBeUndefined();
  });

  it('day records: one per day, by day, replaced on put (DL-113)', async () => {
    const uow = make();
    const day = (d: string) => d as DayRecord['diaryDay'];
    const move = { componentKey: 'c1', fromMealKey: 'm1', toMealKey: 'm2' };
    await uow.write(async (r) => {
      await r.days.put({ ...meta(91), diaryDay: day('2027-01-05'), moves: [move] });
      await r.days.put({ ...meta(91), diaryDay: day('2027-01-05'), moves: [] });
      await r.days.put({ ...meta(92), diaryDay: day('2027-01-06'), moves: [move] });
    });
    expect((await uow.read((r) => r.days.get(day('2027-01-05'))))?.moves).toEqual([]);
    expect((await uow.read((r) => r.days.get(day('2027-01-06'))))?.moves).toEqual([move]);
    expect(await uow.read((r) => r.days.get(day('2027-01-07')))).toBeUndefined();
  });

  it('foods: a food and its profile versions (NUT-7, NUT-10)', async () => {
    const uow = make();
    const food = {
      ...meta(81),
      names: { he: 'synthetic drink' },
      kind: 'custom' as const,
      origin: { source: 'label' as const },
      currentProfileId: id(83),
      searchTokens: ['synthetic', 'drink'],
    };
    const profile = (n: number, version: number) => ({
      ...meta(n),
      foodId: id(81),
      version,
      basis: { quantity: 100, unit: 'ml' as const },
      state: 'asSold' as const,
      ediblePortion: true,
      nutrients: { energyKcal: 50 + version, protein: null },
      servings: [{ label: 'bottle', amount: 250 }],
      capturedAt: at,
    });
    await uow.write(async (r) => {
      await r.foods.putFood(food);
      await r.foods.putProfile(profile(82, 1));
      await r.foods.putProfile(profile(83, 2));
    });
    expect(await uow.read((r) => r.foods.listFoods())).toEqual([food]);
    expect(await uow.read((r) => r.foods.getFood(id(81)))).toEqual(food);
    expect((await uow.read((r) => r.foods.getProfile(id(83))))?.nutrients).toEqual({ energyKcal: 52, protein: null });
    expect(await uow.read((r) => r.foods.getProfile(id(84)))).toBeUndefined();
  });

  it('a read transaction refuses to write', async () => {
    const uow = make();
    await expect(uow.read((r) => r.profile.put(profile))).rejects.toThrow();
  });
});

describe.each(storages)('DataStore contract: %s (DAT-1, DAT-2, DAT-4)', (_name, make) => {
  const food = { id: id(20), name: 'synthetic food' };

  it('dumpAll returns every store, with records where they were written', async () => {
    const { uow, data } = make();
    await uow.write(async (r) => {
      await r.profile.put(profile);
      await r.meta.put('userId', id(0));
      await r.goals.add(goal(3, '2027-01-05'));
    });
    const dump = await data.dumpAll();
    expect(Object.keys(dump).sort()).toEqual([...STORE_NAMES].sort());
    expect(dump.profile).toEqual([profile]);
    expect(dump.meta).toEqual([{ key: 'userId', value: id(0) }]);
    expect(dump.goalChanges).toHaveLength(1);
    expect(dump.foods).toEqual([]);
  });

  it('replaceAll removes what was there and writes the new records', async () => {
    const { uow, data } = make();
    await uow.write((r) => r.goals.add(goal(3, '2027-01-05')));
    await data.replaceAll({ profile: [profile], settings: [settings], foods: [food] });
    expect(await uow.read((r) => r.profile.get())).toEqual(profile);
    expect(await uow.read((r) => r.goals.list())).toEqual([]);
    expect((await data.dumpAll()).foods).toEqual([food]);
  });

  it('T7: a restore that fails part-way keeps the old data', async () => {
    const { uow, data } = make();
    await uow.write((r) => r.profile.put(profile));
    const dup = goal(3, '2027-01-05');
    await expect(data.replaceAll({ settings: [settings], goalChanges: [dup, dup] })).rejects.toThrow();
    expect(await uow.read((r) => r.profile.get())).toEqual(profile);
    expect(await uow.read((r) => r.settings.get())).toBeUndefined();
  });

  it('clearAll deletes everything', async () => {
    const { uow, data } = make();
    await uow.write(async (r) => {
      await r.profile.put(profile);
      await r.settings.put(settings);
    });
    await data.replaceAll({ ...(await data.dumpAll()), foods: [food] });
    await data.clearAll();
    const dump = await data.dumpAll();
    expect(Object.values(dump).every((records) => records?.length === 0)).toBe(true);
  });
});

describe('Dexie schema v1 (DATA_MODEL §5, DL-55)', () => {
  it('every store has the primary key the backup format expects', async () => {
    const db = new CoolcalDb(`test-${crypto.randomUUID()}`);
    dbs.push(db);
    await db.open();
    expect(Object.fromEntries(db.tables.map((t) => [t.name, t.schema.primKey.keyPath]))).toEqual(STORES);
  });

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
