// Foods typed in from a label, edited as new profile versions (NUT-7, NUT-10, DL-82), and the bundled reference
// foods: search and copy on first use (NUT-8, DL-28, DL-86). Synthetic products only.
import { describe, expect, it, vi } from 'vitest';
import { memoryReferenceCatalog, SAMPLE_REFERENCE_FOODS } from '../../adapters/catalog/memoryCatalog';
import { memoryStorage } from '../../adapters/persistence/memory/unitOfWork';
import { nutrientsOf, type LabelInput } from '../../domain/food/food';
import { formatUuidV7, type Id } from '../../domain/shared/id';
import { ChangeBus } from '../changes';
import type { Clock, ReferenceCatalog } from '../ports';
import { foodUseCases } from './foods';
import { profileUseCases } from './profile';

async function setup(catalog: ReferenceCatalog = memoryReferenceCatalog(SAMPLE_REFERENCE_FOODS, '2020-01-01')) {
  const clock: Clock = { now: () => new Date('2027-01-05T08:00:00Z'), utcOffsetMinutes: () => 120 };
  let n = 0;
  const ids = { next: () => formatUuidV7(1_700_000_000_000 + n++, new Uint8Array(10)) };
  const { uow } = memoryStorage();
  const bus = new ChangeBus();
  const storage = { status: async () => ({ persisted: true }), request: async () => true };
  await profileUseCases({ uow, clock, ids, storage, bus }).completeOnboarding({
    units: 'metric',
    locale: 'he',
    weightDevice: 'homeScale',
    goal: 'cut',
  });
  return { foods: foodUseCases({ uow, clock, ids, bus, catalog }), bus, uow };
}

const shake: LabelInput = {
  name: ' synthetic shake ',
  basisUnit: 'ml',
  energyKcal: 56,
  protein: 10,
  carbohydrate: null,
  fat: 0.5,
  servings: [{ label: ' bottle ', amount: 250 }],
};

describe('foods from a label (NUT-7)', () => {
  it('saves a new food with its first profile, per 100 ml; announces "food"', async () => {
    const { foods, bus } = await setup();
    const announced = vi.fn();
    bus.subscribe(['food'], announced);
    const saved = await foods.saveLabel(shake);
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    expect(saved.value.food).toMatchObject({
      names: { he: 'synthetic shake' },
      kind: 'custom',
      origin: { source: 'label' },
      searchTokens: ['synthetic', 'shake'],
      currentProfileId: saved.value.profile.id,
    });
    expect(saved.value.profile).toMatchObject({
      version: 1,
      basis: { quantity: 100, unit: 'ml' },
      nutrients: { energyKcal: 56, protein: 10, carbohydrate: null, fat: 0.5 },
      servings: [{ label: 'bottle', amount: 250 }],
    });
    expect(announced).toHaveBeenCalledTimes(1);
    expect((await foods.list()).map((f) => f.food.names.he)).toEqual(['synthetic shake']);
  });

  it('an edit is a new profile version of the same food (NUT-10)', async () => {
    const { foods, uow } = await setup();
    const first = await foods.saveLabel(shake);
    if (!first.ok) throw new Error('not saved');
    const second = await foods.saveLabel(
      { ...shake, name: 'synthetic shake zero', energyKcal: 50 },
      first.value.food.id,
    );
    if (!second.ok) throw new Error('not saved');
    expect(second.value.food.id).toBe(first.value.food.id);
    expect(second.value.profile.version).toBe(2);
    expect(second.value.food.searchTokens).toEqual(['synthetic', 'shake', 'zero']);
    expect(await foods.label(first.value.food.id)).toMatchObject({ name: 'synthetic shake zero', energyKcal: 50 });
    // The old version is still there, for entries that point at it.
    expect((await uow.read((r) => r.foods.getProfile(first.value.profile.id)))?.nutrients.energyKcal).toBe(56);
    expect(await foods.list()).toHaveLength(1);
  });

  it('says what is wrong, and refuses an unknown food', async () => {
    const { foods } = await setup();
    expect(await foods.saveLabel({ ...shake, name: '', energyKcal: -1 })).toEqual({
      ok: false,
      error: ['name', 'energyKcal'],
    });
    const unknown = formatUuidV7(1, new Uint8Array(10)) as Id;
    expect(await foods.saveLabel(shake, unknown)).toEqual({ ok: false, error: 'notFound' });
    expect(await foods.label(unknown)).toBeUndefined();
  });

  it('lists foods by name, without deleted ones or ones whose profile is missing', async () => {
    const { foods, uow } = await setup();
    const b = await foods.saveLabel({ ...shake, name: 'b drink' });
    await foods.saveLabel({ ...shake, name: 'a drink' });
    const c = await foods.saveLabel({ ...shake, name: 'c drink' });
    if (!b.ok || !c.ok) throw new Error('not saved');
    await uow.write(async (r) => {
      await r.foods.putFood({ ...b.value.food, deletedAt: b.value.food.createdAt });
      await r.foods.putFood({ ...c.value.food, currentProfileId: formatUuidV7(2, new Uint8Array(10)) as Id });
    });
    expect((await foods.list()).map((f) => f.food.names.he)).toEqual(['a drink']);
    expect(await foods.saveLabel(shake, b.value.food.id)).toEqual({ ok: false, error: 'notFound' });
  });
});

describe('reference foods (NUT-8, DL-28)', () => {
  it("search lists the user's own foods first, then reference foods, with the source to credit", async () => {
    const { foods } = await setup();
    await foods.saveLabel({ ...shake, name: 'אורז פריך סינתטי' });
    const found = await foods.search('אורז');
    expect(found.mine.map((v) => v.food.names.he)).toEqual(['אורז פריך סינתטי']);
    expect(found.reference.map((f) => f.code)).toEqual(['1', '2']); // cooked before raw (DL-87)
    expect(found.attribution?.he).toContain('מקור');
  });

  it("a reference food is copied into the user's data once, and then found as their own", async () => {
    const { foods, bus } = await setup();
    const announced = vi.fn();
    bus.subscribe(['food'], announced);
    const first = await foods.useReference('3');
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.value.food).toMatchObject({
      names: { he: 'טחינה גולמית', en: 'Tahini, raw paste' },
      kind: 'generic',
      origin: { source: 'tzameret', sourceId: '3', datasetVersion: '2020-01-01' },
    });
    expect(first.value.profile).toMatchObject({ version: 1, basis: { quantity: 100, unit: 'g' }, state: 'asSold' });
    expect(announced).toHaveBeenCalledTimes(1);

    const again = await foods.useReference('3');
    expect(again.ok && again.value.food.id).toBe(first.value.food.id);
    expect(await foods.list()).toHaveLength(1);

    const found = await foods.search('טחינה');
    expect(found.mine.map((v) => v.food.id)).toEqual([first.value.food.id]);
    expect(found.reference).toEqual([]);

    // Household units in grams make "2 כפות" known (NUT-4).
    const twoSpoons = nutrientsOf(first.value.profile, {
      kind: 'amount',
      amount: { kind: 'exact', value: 2 },
      unit: { kind: 'household', id: 'tbsp', label: 'כפות' },
    });
    expect(twoSpoons.ok && twoSpoons.value['energyKcal']).toBe(180);
  });

  it('refuses a code the dataset does not have', async () => {
    const { foods } = await setup();
    expect(await foods.useReference('999')).toEqual({ ok: false, error: 'notFound' });
  });

  it("when the reference file cannot load, the user's own foods are still found", async () => {
    const { foods } = await setup({ load: () => Promise.reject(new Error('offline')) });
    await foods.saveLabel({ ...shake, name: 'אורז פריך סינתטי' });
    const found = await foods.search('אורז');
    expect(found).toMatchObject({ reference: [], attribution: null });
    expect(found.mine).toHaveLength(1);
    expect(await foods.useReference('1')).toEqual({ ok: false, error: 'notFound' });
  });
});
