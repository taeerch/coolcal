// Body measurement use cases (BOD-1, BOD-2, BOD-5, BOD-8, US-11). Synthetic values only.
import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../../adapters/persistence/memory/unitOfWork';
import type { DiaryDay } from '../../domain/shared/diaryDay';
import { formatUuidV7, type Id } from '../../domain/shared/id';
import { ChangeBus } from '../changes';
import type { Clock } from '../ports';
import { bodyUseCases } from './body';
import { profileUseCases } from './profile';

async function setup(onboarding: Record<string, unknown> = {}) {
  // 2027-01-20, a Wednesday.
  const clock: Clock = { now: () => new Date('2027-01-20T08:00:00Z'), utcOffsetMinutes: () => 120 };
  let n = 0;
  const ids = { next: () => formatUuidV7(1_700_000_000_000 + n++, new Uint8Array(10)) };
  const { uow } = memoryStorage();
  const bus = new ChangeBus();
  const storage = { status: async () => ({ persisted: true }), request: async () => true };
  const profile = profileUseCases({ uow, clock, ids, storage, bus });
  await profile.completeOnboarding({
    units: 'metric',
    locale: 'he',
    weightDevice: 'seca',
    goal: 'cut',
    ...onboarding,
  });
  const topics: string[][] = [];
  bus.subscribe(['body', 'settings'], (t) => topics.push([...t]));
  return { body: bodyUseCases({ uow, clock, ids, bus }), topics };
}

const day = (d: string) => d as DiaryDay;

describe('body use cases', () => {
  it('BOD-1, BOD-8: a seca session keeps the waist as a tape measure at the navel, all in one session', async () => {
    const { body, topics } = await setup();
    const result = await body.addSession({
      day: day('2027-01-19'),
      device: 'seca',
      weightKg: 80.2,
      waistCm: 92,
      bodyFatPct: 30.1,
      muscleMassKg: 30,
      note: ' after training ',
    });
    expect(result.ok).toBe(true);
    expect(topics).toContainEqual(['body']);
    const { measurements, series } = await body.overview();
    expect(measurements.map((m) => [m.kind, m.device, m.value, m.site, m.note])).toEqual([
      ['weight', 'seca', 80.2, undefined, 'after training'],
      ['waist', 'tape', 92, 'navel', 'after training'],
      ['bodyFatPct', 'seca', 30.1, undefined, 'after training'],
      ['muscleMass', 'seca', 30, undefined, 'after training'],
    ]);
    expect(new Set(measurements.map((m) => m.sessionId)).size).toBe(1);
    expect(series.map((s) => `${s.key.kind}/${s.key.device}`)).toEqual([
      'weight/seca',
      'waist/tape',
      'bodyFatPct/seca',
      'muscleMass/seca',
    ]);
  });

  it('a home weigh-in takes no body composition; nothing, a typo or a future day is refused', async () => {
    const { body } = await setup();
    expect(await body.addSession({ day: day('2027-01-20'), device: 'homeScale', bodyFatPct: 30 })).toEqual({
      ok: false,
      error: 'empty',
    });
    expect(await body.addSession({ day: day('2027-01-20'), device: 'seca', weightKg: 800, waistCm: 9 })).toEqual({
      ok: false,
      error: ['weightKg', 'waistCm'],
    });
    expect(await body.addSession({ day: day('2027-01-21'), device: 'homeScale', weightKg: 80 })).toEqual({
      ok: false,
      error: 'future',
    });
    expect((await body.addSession({ day: day('2027-01-20'), device: 'homeScale', weightKg: 79.6 })).ok).toBe(true);
    expect((await body.overview()).measurements.map((m) => m.device)).toEqual(['homeScale']);
  });

  it('BOD-5: a value is corrected or removed; a typo or a removed one is refused', async () => {
    const { body } = await setup();
    await body.addSession({ day: day('2027-01-20'), device: 'homeScale', weightKg: 79.6 });
    const [weight] = (await body.overview()).measurements;
    if (!weight) throw new Error('none');
    expect(await body.update(weight.id, 790)).toEqual({ ok: false, error: 'invalid' });
    expect((await body.update(weight.id, 79)).ok).toBe(true);
    expect((await body.overview()).measurements[0]?.value).toBe(79);
    expect((await body.remove(weight.id)).ok).toBe(true);
    expect((await body.overview()).measurements).toEqual([]);
    expect(await body.remove(weight.id)).toEqual({ ok: false, error: 'notFound' });
    expect(await body.update('missing' as Id, 79)).toEqual({ ok: false, error: 'notFound' });
  });

  it('BOD-2: the onboarding weight starts its schedule; intervals change, within 1 to 90 days', async () => {
    const { body } = await setup({ weight: 82 });
    const first = await body.overview();
    expect(first.measurements.map((m) => [m.kind, m.device, m.value])).toEqual([['weight', 'seca', 82]]);
    expect(first.due).toEqual([]);
    expect(first.intervals).toEqual({ weighInIntervalDays: 7, secaIntervalDays: 14 });
    expect(await body.setIntervals({ weighInIntervalDays: 0, secaIntervalDays: 14 })).toEqual({
      ok: false,
      error: 'invalid',
    });
    expect((await body.setIntervals({ weighInIntervalDays: 7, secaIntervalDays: 1 })).ok).toBe(true);
    // The seca weight from onboarding was today: 0 days since, and the interval is now 1.
    expect((await body.overview()).intervals.secaIntervalDays).toBe(1);
    expect((await body.overview()).due).toEqual([]);
  });
});
