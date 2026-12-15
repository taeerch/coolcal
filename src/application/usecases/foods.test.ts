// Foods typed in from a label, edited as new profile versions (NUT-7, NUT-10, DL-82). Synthetic products only.
import { describe, expect, it, vi } from 'vitest';
import { memoryStorage } from '../../adapters/persistence/memory/unitOfWork';
import type { LabelInput } from '../../domain/food/food';
import { formatUuidV7, type Id } from '../../domain/shared/id';
import { ChangeBus } from '../changes';
import type { Clock } from '../ports';
import { foodUseCases } from './foods';
import { profileUseCases } from './profile';

async function setup() {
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
  return { foods: foodUseCases({ uow, clock, ids, bus }), bus, uow };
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
