// Water: a glass in one tap, "−" for the last glass, other amounts, edits and the day's total (HYD-1…HYD-3).
import { describe, expect, it, vi } from 'vitest';
import { memoryStorage } from '../../adapters/persistence/memory/unitOfWork';
import type { DiaryDay } from '../../domain/shared/diaryDay';
import { formatUuidV7, type Id } from '../../domain/shared/id';
import { ChangeBus } from '../changes';
import { profileUseCases } from './profile';
import { waterUseCases } from './water';

async function setup() {
  let now = new Date('2027-01-05T08:00:00Z'); // 10:00 in Israel: diary day 2027-01-05
  const clock = { now: () => now, utcOffsetMinutes: () => 120 };
  let n = 0;
  const ids = { next: () => formatUuidV7(1_700_000_000_000 + n++, new Uint8Array(10)) };
  const { uow } = memoryStorage();
  const bus = new ChangeBus();
  const profile = profileUseCases({
    uow,
    clock,
    ids,
    storage: { status: async () => ({ persisted: true }), request: async () => true },
    bus,
  });
  await profile.completeOnboarding({ units: 'metric', locale: 'he', weightDevice: 'homeScale', goal: 'cut' });
  const later = (minutes: number) => {
    now = new Date(now.getTime() + minutes * 60_000);
  };
  return { water: waterUseCases({ uow, clock, ids, bus }), profile, bus, later };
}

describe('water (HYD-1…HYD-3)', () => {
  it('HYD-1: a tap adds a glass of the size in settings, on the current diary day; announces "water"', async () => {
    const { water, profile, bus, later } = await setup();
    const announced = vi.fn();
    bus.subscribe(['water'], announced);
    await water.addGlass();
    later(5);
    await profile.updateWaterGlass(300);
    await water.addGlass();
    const day = await water.day();
    expect(day).toMatchObject({ day: '2027-01-05', totalMl: 550, glassMl: 300, targetMl: null });
    expect(day.drinks.map((d) => d.ml)).toEqual([250, 300]);
    expect(announced).toHaveBeenCalledTimes(3); // two glasses and the new glass size
  });

  it('HYD-2: "−" removes the last glass of the usual size, not a bottle typed in after it', async () => {
    const { water, later } = await setup();
    await water.addGlass();
    later(1);
    await water.addGlass();
    later(1);
    expect(await water.add(750)).toEqual({ ok: true, value: undefined });
    expect(await water.removeGlass()).toBe(true);
    expect((await water.day()).drinks.map((d) => d.ml)).toEqual([250, 750]);
    expect(await water.removeGlass()).toBe(true);
    expect(await water.removeGlass()).toBe(true); // no glass left: the last drink
    expect(await water.removeGlass()).toBe(false);
    expect((await water.day()).totalMl).toBe(0);
  });

  it('HYD-2: other amounts, edits and removals from the day’s list; nonsense is refused', async () => {
    const { water } = await setup();
    expect(await water.add(0)).toEqual({ ok: false, error: 'invalid' });
    expect(await water.add(5000)).toEqual({ ok: false, error: 'invalid' });
    await water.add(330);
    const [drink] = (await water.day()).drinks;
    if (!drink) throw new Error('no drink');
    expect(await water.update(drink.id, 500)).toEqual({ ok: true, value: undefined });
    expect(await water.update(drink.id, Number.NaN)).toEqual({ ok: false, error: 'invalid' });
    expect((await water.day()).totalMl).toBe(500);
    expect(await water.remove(drink.id)).toEqual({ ok: true, value: undefined });
    expect(await water.remove(drink.id)).toEqual({ ok: false, error: 'notFound' });
    expect(await water.update(drink.id, 250)).toEqual({ ok: false, error: 'notFound' });
    const unknown = formatUuidV7(1, new Uint8Array(10)) as Id;
    expect(await water.remove(unknown)).toEqual({ ok: false, error: 'notFound' });
  });

  it('an earlier day gets its own drinks', async () => {
    const { water } = await setup();
    const yesterday = '2027-01-04' as DiaryDay;
    await water.addGlass(yesterday);
    await water.add(500, yesterday);
    expect((await water.day(yesterday)).totalMl).toBe(750);
    expect((await water.day()).totalMl).toBe(0);
    expect(await water.removeGlass(yesterday)).toBe(true);
    expect((await water.day(yesterday)).totalMl).toBe(500);
  });

  it('HYD-3: an optional daily target, removable', async () => {
    const { water, profile } = await setup();
    expect(await profile.updateWaterTarget(50)).toEqual({ ok: false, error: 'invalid' });
    expect(await profile.updateWaterTarget(2500)).toEqual({ ok: true, value: undefined });
    expect((await water.day()).targetMl).toBe(2500);
    expect(await profile.updateWaterTarget(null)).toEqual({ ok: true, value: undefined });
    expect((await water.day()).targetMl).toBeNull();
  });
});
