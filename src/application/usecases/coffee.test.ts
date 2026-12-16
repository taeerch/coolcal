// Coffee: types, a cup in one tap, its additions as one linked diary entry (COF-1, COF-2, COF-4, US-9, DL-111).
// Synthetic foods only.
import { describe, expect, it, vi } from 'vitest';
import { memoryReferenceCatalog, SAMPLE_REFERENCE_FOODS } from '../../adapters/catalog/memoryCatalog';
import { memoryStorage } from '../../adapters/persistence/memory/unitOfWork';
import type { CoffeeType } from '../../domain/coffee/coffee';
import { snacks, type DiaryEntry } from '../../domain/diary/diary';
import type { DiaryDay } from '../../domain/shared/diaryDay';
import { formatUuidV7 } from '../../domain/shared/id';
import type { Quantity } from '../../domain/units/quantity';
import { ChangeBus } from '../changes';
import { coffeeUseCases } from './coffee';
import { foodUseCases } from './foods';
import { profileUseCases } from './profile';
import { waterUseCases } from './water';

const ml = (value: number): Quantity => ({ kind: 'amount', amount: { kind: 'exact', value }, unit: { kind: 'ml' } });
const g = (value: number): Quantity => ({ kind: 'amount', amount: { kind: 'exact', value }, unit: { kind: 'g' } });
const day = '2027-01-05' as DiaryDay;

async function setup() {
  const clock = { now: () => new Date('2027-01-05T08:00:00Z'), utcOffsetMinutes: () => 120 };
  let n = 0;
  const ids = { next: () => formatUuidV7(1_700_000_000_000 + n++, new Uint8Array(10)) };
  const { uow, data } = memoryStorage();
  const bus = new ChangeBus();
  const profile = profileUseCases({
    uow,
    clock,
    ids,
    storage: { status: async () => ({ persisted: true }), request: async () => true },
    bus,
  });
  await profile.completeOnboarding({ units: 'metric', locale: 'he', weightDevice: 'homeScale', goal: 'cut' });
  const foods = foodUseCases({ uow, clock, ids, bus, catalog: memoryReferenceCatalog(SAMPLE_REFERENCE_FOODS) });
  // 60 kcal per 100 ml; 400 kcal per 100 g.
  const milk = await foods.saveLabel({
    name: 'חלב סינתטי',
    basisUnit: 'ml',
    energyKcal: 60,
    protein: 3,
    carbohydrate: 5,
    fat: 3,
    servings: [],
  });
  const sugar = await foods.saveLabel({
    name: 'סוכר סינתטי',
    basisUnit: 'g',
    energyKcal: 400,
    protein: 0,
    carbohydrate: 100,
    fat: 0,
    servings: [],
  });
  if (!milk.ok || !sugar.ok) throw new Error('not saved');
  const coffee = coffeeUseCases({ uow, clock, ids, bus });
  const latte: CoffeeType = {
    id: 'latte',
    name: 'הפוך',
    sizeMl: 250,
    additions: [
      { foodId: milk.value.food.id, quantity: ml(150) },
      { foodId: sugar.value.food.id, quantity: g(5) },
    ],
  };
  const entries = async () => ((await data.dumpAll()).diaryEntries ?? []) as DiaryEntry[];
  return { coffee, latte, bus, entries, water: waterUseCases({ uow, clock, ids, bus }), milk: milk.value.food.id };
}

describe('coffee (COF-1, COF-2, DL-111)', () => {
  it('COF-1: two simple types to start with; a tap logs a cup with nothing to count', async () => {
    const { coffee, entries } = await setup();
    const view = await coffee.day();
    expect(view.types.map((v) => [v.type.name, v.type.sizeMl, v.kcal])).toEqual([
      ['קפה שחור', 200, 0],
      ['אספרסו', 30, 0],
    ]);
    expect(await coffee.add('espresso')).toEqual({ ok: true, value: undefined });
    const after = await coffee.day();
    expect(after.cups.map((c) => [c.name, c.sizeMl, c.diaryEntryId])).toEqual([['אספרסו', 30, undefined]]);
    expect(await entries()).toEqual([]);
  });

  it('US-9: a cup with milk and sugar makes exactly one linked entry outside meals, with their nutrients', async () => {
    const { coffee, latte, entries, bus } = await setup();
    expect(await coffee.saveTypes([latte])).toEqual({ ok: true, value: undefined });
    const type = (await coffee.day()).types[0];
    expect(type?.additions.map((a) => [a.name, a.nutrients?.['energyKcal']])).toEqual([
      ['חלב סינתטי', 90],
      ['סוכר סינתטי', 20],
    ]);
    expect(type?.kcal).toBe(110);
    const announced = vi.fn();
    bus.subscribe(['diary'], announced);
    await coffee.add('latte', day);
    expect(announced).toHaveBeenCalledOnce();
    const [entry] = await entries();
    const [cup] = (await coffee.day(day)).cups;
    expect(entry).toMatchObject({
      kind: 'unplanned',
      foodName: 'הפוך',
      nutrients: { energyKcal: 110, protein: 4.5, carbohydrate: 12.5, fat: 4.5 },
      linkedCoffeeId: cup?.id,
      note: 'חלב סינתטי, סוכר סינתטי',
    });
    expect(entry?.plan).toBeUndefined();
    expect(cup?.diaryEntryId).toBe(entry?.id);
    expect((await coffee.day(day)).kcal).toEqual({ [cup?.id ?? '']: 110 });
    // Counted in the day, shown with the coffee rather than as a snack.
    expect(snacks((await entries()) as DiaryEntry[])).toEqual([]);
  });

  it('US-9: deleting the cup deletes its entry in the same step', async () => {
    const { coffee, latte, entries } = await setup();
    await coffee.saveTypes([latte]);
    await coffee.add('latte', day);
    const [cup] = (await coffee.day(day)).cups;
    expect(await coffee.remove(cup?.id as never)).toBe(true);
    expect((await coffee.day(day)).cups).toEqual([]);
    expect((await entries()).every((e) => e.deletedAt)).toBe(true);
    expect(await coffee.remove(cup?.id as never)).toBe(false);
  });

  it('a changed type reaches new cups only; an addition without values leaves the calories unknown', async () => {
    const { coffee, latte, milk } = await setup();
    await coffee.saveTypes([latte]);
    await coffee.add('latte', day);
    // Milk by the cup is not a unit the food knows: its calories cannot be worked out.
    const cups = {
      kind: 'amount',
      amount: { kind: 'exact', value: 1 },
      unit: { kind: 'piece', label: 'כוס' },
    } as const;
    await coffee.saveTypes([{ ...latte, name: 'הפוך גדול', additions: [{ foodId: milk, quantity: cups }] }]);
    await coffee.add('latte', day);
    const view = await coffee.day(day);
    expect(view.cups.map((c) => c.name)).toEqual(['הפוך', 'הפוך גדול']);
    expect(Object.values(view.kcal)).toEqual([110, null]);
    expect(view.types[0]?.kcal).toBeNull();
  });

  it('types are checked: a name, a cup of 10–1000 ml, amounts, no more than twelve; a day to come is refused', async () => {
    const { coffee, latte, milk } = await setup();
    expect(await coffee.saveTypes([{ ...latte, name: ' ' }])).toEqual({ ok: false, error: 'name' });
    expect(await coffee.saveTypes([{ ...latte, sizeMl: 5 }])).toEqual({ ok: false, error: 'size' });
    expect(await coffee.saveTypes([latte, latte])).toEqual({ ok: false, error: 'duplicate' });
    expect(
      await coffee.saveTypes([{ ...latte, additions: [{ foodId: milk, quantity: { kind: 'unlimited' } }] }]),
    ).toEqual({ ok: false, error: 'amount' });
    expect(await coffee.saveTypes(Array.from({ length: 13 }, (_, i) => ({ ...latte, id: `t${i}` })))).toEqual({
      ok: false,
      error: 'tooMany',
    });
    expect(await coffee.add('nothing', day)).toEqual({ ok: false, error: 'noType' });
    expect(await coffee.add('black', '2027-01-06' as DiaryDay)).toEqual({ ok: false, error: 'future' });
  });

  it('COF-4: coffee counts toward water only when chosen (off by default, Q-14)', async () => {
    const { coffee, water } = await setup();
    await coffee.add('black', day);
    expect((await water.day(day)).totalMl).toBe(0);
    await coffee.setCountsAsWater(true);
    expect(await water.day(day)).toMatchObject({ totalMl: 200, coffeeMl: 200 });
    expect((await coffee.day(day)).countsAsWater).toBe(true);
  });
});
