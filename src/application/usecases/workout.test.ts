// Workouts: workout A or B a day, or neither, counted in History and the report (WRK-2, WRK-3; owner, DL-108, DL-114).
import { describe, expect, it, vi } from 'vitest';
import { memoryStorage } from '../../adapters/persistence/memory/unitOfWork';
import { summarizePeriod } from '../../domain/diary/summary';
import type { DiaryDay } from '../../domain/shared/diaryDay';
import { formatUuidV7, type Id } from '../../domain/shared/id';
import type { Instant } from '../../domain/shared/instant';
import { ChangeBus } from '../changes';
import { diaryUseCases } from './diary';
import { profileUseCases } from './profile';
import { workoutUseCases } from './workout';

async function setup() {
  const clock = { now: () => new Date('2027-01-05T08:00:00Z'), utcOffsetMinutes: () => 120 };
  let n = 0;
  const ids = { next: () => formatUuidV7(1_700_000_000_000 + n++, new Uint8Array(10)) };
  const storage = memoryStorage();
  const bus = new ChangeBus();
  const profile = profileUseCases({
    uow: storage.uow,
    clock,
    ids,
    storage: { status: async () => ({ persisted: true }), request: async () => true },
    bus,
  });
  await profile.completeOnboarding({ units: 'metric', locale: 'he', weightDevice: 'homeScale', goal: 'cut' });
  const deps = { uow: storage.uow, clock, ids, bus };
  return { workout: workoutUseCases(deps), diary: diaryUseCases(deps), bus, data: storage.data };
}

const d = (day: string) => day as DiaryDay;

describe('workouts (WRK-2, WRK-3, DL-108, DL-114)', () => {
  it('A or B marks the day, the other one replaces it, null clears it; each change announces "workout"', async () => {
    const { workout, bus } = await setup();
    const announced = vi.fn();
    bus.subscribe(['workout'], announced);
    expect(await workout.day(d('2027-01-05'))).toBeNull();
    expect(await workout.set(d('2027-01-05'), 'A')).toEqual({ ok: true, value: undefined });
    expect(await workout.day(d('2027-01-05'))).toBe('A');
    expect(await workout.day(d('2027-01-04'))).toBeNull();
    await workout.set(d('2027-01-05'), 'B');
    expect(await workout.day(d('2027-01-05'))).toBe('B');
    await workout.set(d('2027-01-05'), null);
    expect(await workout.day(d('2027-01-05'))).toBeNull();
    await workout.set(d('2027-01-05'), 'A');
    expect(await workout.day(d('2027-01-05'))).toBe('A');
    expect(announced).toHaveBeenCalledTimes(4);
  });

  it('one record per day, kept soft-deleted when cleared; the same choice twice changes nothing', async () => {
    const { workout, bus, data } = await setup();
    await workout.set(d('2027-01-03'), 'B');
    const announced = vi.fn();
    bus.subscribe(['workout'], announced);
    await workout.set(d('2027-01-03'), 'B');
    await workout.set(d('2027-01-02'), null);
    expect(announced).not.toHaveBeenCalled();
    await workout.set(d('2027-01-03'), null);
    const records = (await data.dumpAll()).workoutDays as { diaryDay: string; value: string; deletedAt?: string }[];
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ diaryDay: '2027-01-03', value: 'B' });
    expect(records[0]?.deletedAt).toBeDefined();
  });

  it('a day ticked before A/B (DL-108) still counts, and choosing A or B replaces it', async () => {
    const { workout, data, diary } = await setup();
    const at = '2027-01-02T08:00:00.000Z' as Instant;
    const userId = ((await data.dumpAll()).meta as { key: string; value: string }[]).find((m) => m.key === 'userId')
      ?.value as Id;
    await data.replaceAll({
      ...(await data.dumpAll()),
      workoutDays: [
        {
          id: formatUuidV7(1, new Uint8Array(10)),
          userId,
          createdAt: at,
          updatedAt: at,
          diaryDay: '2027-01-02',
          value: 'workout',
        },
      ],
    });
    expect(await workout.day(d('2027-01-02'))).toBe('workout');
    expect(summarizePeriod((await diary.period(d('2027-01-01'), d('2027-01-05'))).days)).toMatchObject({
      workouts: 1,
      workoutsA: 0,
      workoutsB: 0,
    });
    await workout.set(d('2027-01-02'), 'A');
    expect(await workout.day(d('2027-01-02'))).toBe('A');
  });

  it('a day that has not come yet cannot be marked', async () => {
    const { workout } = await setup();
    expect(await workout.set(d('2027-01-06'), 'A')).toEqual({ ok: false, error: 'future' });
    expect(await workout.day(d('2027-01-06'))).toBeNull();
  });

  it('WRK-3: the period counts workout days, A and B apart, with food logged or not', async () => {
    const { workout, diary } = await setup();
    await workout.set(d('2027-01-01'), 'A');
    await workout.set(d('2027-01-03'), 'B');
    await workout.set(d('2027-01-04'), 'A');
    await workout.set(d('2027-01-05'), 'A');
    await workout.set(d('2027-01-04'), null);
    const { days } = await diary.period(d('2027-01-01'), d('2027-01-05'));
    expect(days.filter((x) => x.workout).map((x) => [x.day, x.workout])).toEqual([
      ['2027-01-01', 'A'],
      ['2027-01-03', 'B'],
      ['2027-01-05', 'A'],
    ]);
    expect(summarizePeriod(days)).toMatchObject({ days: 5, logged: 0, workouts: 3, workoutsA: 2, workoutsB: 1 });
  });
});
