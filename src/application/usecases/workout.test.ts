// Workouts: one checkbox a day, counted in History and the report (WRK-2, WRK-3 as simplified by the owner, DL-108).
import { describe, expect, it, vi } from 'vitest';
import { memoryStorage } from '../../adapters/persistence/memory/unitOfWork';
import { summarizePeriod } from '../../domain/diary/summary';
import type { DiaryDay } from '../../domain/shared/diaryDay';
import { formatUuidV7 } from '../../domain/shared/id';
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

describe('workouts (WRK-2, WRK-3, DL-108)', () => {
  it('a tick marks the day, an untick clears it; each change announces "workout"', async () => {
    const { workout, bus } = await setup();
    const announced = vi.fn();
    bus.subscribe(['workout'], announced);
    expect(await workout.day(d('2027-01-05'))).toBe(false);
    expect(await workout.set(d('2027-01-05'), true)).toEqual({ ok: true, value: undefined });
    expect(await workout.day(d('2027-01-05'))).toBe(true);
    expect(await workout.day(d('2027-01-04'))).toBe(false);
    await workout.set(d('2027-01-05'), false);
    expect(await workout.day(d('2027-01-05'))).toBe(false);
    await workout.set(d('2027-01-05'), true);
    expect(await workout.day(d('2027-01-05'))).toBe(true);
    expect(announced).toHaveBeenCalledTimes(3);
  });

  it('one record per day, kept soft-deleted when unticked; ticking twice changes nothing', async () => {
    const { workout, bus, data } = await setup();
    await workout.set(d('2027-01-03'), true);
    const announced = vi.fn();
    bus.subscribe(['workout'], announced);
    await workout.set(d('2027-01-03'), true);
    expect(announced).not.toHaveBeenCalled();
    await workout.set(d('2027-01-03'), false);
    const records = (await data.dumpAll()).workoutDays as { diaryDay: string; value: string; deletedAt?: string }[];
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ diaryDay: '2027-01-03', value: 'workout' });
    expect(records[0]?.deletedAt).toBeDefined();
  });

  it('a day that has not come yet cannot be marked', async () => {
    const { workout } = await setup();
    expect(await workout.set(d('2027-01-06'), true)).toEqual({ ok: false, error: 'future' });
    expect(await workout.day(d('2027-01-06'))).toBe(false);
  });

  it('WRK-3: the period counts workout days, with food logged or not', async () => {
    const { workout, diary } = await setup();
    await workout.set(d('2027-01-01'), true);
    await workout.set(d('2027-01-03'), true);
    await workout.set(d('2027-01-04'), true);
    await workout.set(d('2027-01-04'), false);
    const { days } = await diary.period(d('2027-01-01'), d('2027-01-05'));
    expect(days.filter((x) => x.workout).map((x) => x.day)).toEqual(['2027-01-01', '2027-01-03']);
    const period = summarizePeriod(days);
    expect(period).toMatchObject({ days: 5, logged: 0, workouts: 2 });
  });
});
