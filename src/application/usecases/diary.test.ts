// Today checklist use cases with in-memory storage (CHK-1…CHK-15). Synthetic plan content only.
/* eslint-disable @typescript-eslint/no-non-null-assertion -- ids created by the setup in this file */
import { describe, expect, it, vi } from 'vitest';
import { memoryReferenceCatalog, SAMPLE_REFERENCE_FOODS } from '../../adapters/catalog/memoryCatalog';
import { memoryStorage } from '../../adapters/persistence/memory/unitOfWork';
import type { DayTemplate } from '../../domain/plan/plan';
import type { DiaryDay } from '../../domain/shared/diaryDay';
import { formatUuidV7, type Id } from '../../domain/shared/id';
import { ChangeBus } from '../changes';
import type { Clock } from '../ports';
import { diaryUseCases } from './diary';
import { foodUseCases } from './foods';
import { planUseCases } from './plan';
import { profileUseCases } from './profile';

const g = { kind: 'g' } as const;
const slices = { kind: 'piece', label: 'slices' } as const;
const tbsp = { kind: 'household', id: 'tbsp', label: 'tbsp' } as const;

const template: DayTemplate = {
  key: 'every',
  name: 'Every day',
  weekdays: [0, 1, 2, 3, 4, 5, 6],
  meals: [
    {
      key: 'breakfast',
      name: 'Breakfast',
      optional: false,
      allowEatenOut: false,
      components: [
        {
          key: 'bread',
          selection: { kind: 'chooseOne' },
          options: [
            {
              key: 'slices',
              parts: [
                {
                  foodText: 'synthetic bread',
                  quantity: { kind: 'amount', amount: { kind: 'exact', value: 2 }, unit: slices },
                },
              ],
              constraints: [],
            },
            {
              key: 'crackers',
              parts: [{ foodText: 'synthetic crackers', quantity: { kind: 'unquantified' } }],
              constraints: [],
            },
          ],
        },
        {
          key: 'spread',
          selection: { kind: 'chooseOne' },
          options: [
            {
              key: 'combo',
              parts: [
                {
                  foodText: 'synthetic cheese',
                  quantity: { kind: 'amount', amount: { kind: 'exact', value: 30 }, unit: g },
                },
                { foodText: 'synthetic vegetables', quantity: { kind: 'unlimited' } },
              ],
              constraints: [],
            },
          ],
        },
      ],
    },
    {
      key: 'lunch',
      name: 'Lunch',
      optional: false,
      allowEatenOut: true,
      components: [
        {
          key: 'grain',
          selection: { kind: 'chooseOne' },
          options: [
            {
              key: 'rice',
              parts: [
                {
                  foodText: 'synthetic rice',
                  quantity: { kind: 'amount', amount: { kind: 'range', min: 3, max: 4 }, unit: tbsp },
                },
              ],
              constraints: [],
            },
            {
              key: 'chicken',
              parts: [
                {
                  foodText: 'synthetic chicken',
                  quantity: { kind: 'amount', amount: { kind: 'exact', value: 180 }, unit: g },
                },
              ],
              constraints: [],
            },
          ],
        },
      ],
    },
  ],
};

async function setup(withPlan = true, linkChicken = false) {
  // 2027-01-05 10:00 local (UTC+2): diary day 2027-01-05.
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
  const plans = planUseCases({ uow, clock, ids, bus });
  const foods = foodUseCases({ uow, clock, ids, bus, catalog: memoryReferenceCatalog(SAMPLE_REFERENCE_FOODS) });
  let versionId: Id | undefined;
  let chickenId: Id | undefined;
  if (linkChicken) {
    const saved = await foods.saveLabel(chickenLabel);
    chickenId = saved.ok ? saved.value.food.id : undefined;
  }
  const withFood = (t: DayTemplate): DayTemplate =>
    JSON.parse(
      JSON.stringify(t).replace(
        '"foodText":"synthetic chicken"',
        `"foodText":"synthetic chicken","foodId":"${chickenId}"`,
      ),
    );
  if (withPlan) {
    versionId = await plans.createDraft({
      name: 'Synthetic',
      source: { kind: 'manual' },
      instructions: [],
      dayTemplates: [chickenId ? withFood(template) : template],
    });
    await plans.activate(versionId, '2027-01-01' as DiaryDay);
  }
  return { diary: diaryUseCases({ uow, clock, ids, bus }), plans, bus, versionId, foods, chickenId };
}

const chickenLabel = {
  name: 'synthetic chicken',
  basisUnit: 'g',
  energyKcal: 165,
  protein: 31,
  carbohydrate: 0,
  fat: null,
  servings: [],
} as const;

const day = '2027-01-05' as DiaryDay;
const opt = (mealKey: string, componentKey: string, optionKey: string) => ({ mealKey, componentKey, optionKey });
const amounts = async (diary: Awaited<ReturnType<typeof setup>>['diary']) =>
  (await diary.day(day)).entries.map((e) => {
    const q = e.actual.quantity;
    return `${e.foodName}:${q.kind === 'amount' && q.amount.kind === 'exact' ? q.amount.value : q.kind}`;
  });

describe('diary use cases', () => {
  it('CHK-1: today’s plan, nothing logged yet', async () => {
    const { diary } = await setup();
    const view = await diary.day();
    expect(view).toMatchObject({ day, today: day, entries: [], skippedMeals: [] });
    expect(view.plan?.template?.key).toBe('every');
  });

  it('CHK-2/CHK-10: one tap logs the option as a snapshot; a second tap removes it; announces "diary"', async () => {
    const { diary, bus, plans, versionId } = await setup();
    const announced = vi.fn();
    bus.subscribe(['diary'], announced);
    expect(await diary.toggleOption(day, opt('breakfast', 'bread', 'slices'))).toEqual({ ok: true, value: undefined });
    const [entry] = (await diary.day(day)).entries;
    expect(entry).toMatchObject({
      kind: 'planned',
      foodName: 'synthetic bread',
      prescribed: { kind: 'amount', amount: { kind: 'exact', value: 2 } },
      actual: { quantity: { kind: 'amount', amount: { kind: 'exact', value: 2 }, unit: slices } },
      plan: { versionId, mealKey: 'breakfast', componentKey: 'bread', optionKey: 'slices', partIndex: 0 },
      nutrients: {},
      tzOffsetMin: 120,
    });
    // The version is now in use (PLN-3).
    expect((await plans.getVersion(versionId!))?.version.lockedAt).toBeDefined();
    await diary.toggleOption(day, opt('breakfast', 'bread', 'slices'));
    expect((await diary.day(day)).entries).toEqual([]);
    expect(announced).toHaveBeenCalledTimes(2);
  });

  it('NUT-4, NFR-6: a linked food gives the entry its nutrients as a snapshot; − / + recomputes them', async () => {
    const { diary, foods, chickenId } = await setup(true, true);
    const chicken = opt('lunch', 'grain', 'chicken');
    await diary.toggleOption(day, chicken);
    const [entry] = (await diary.day(day)).entries;
    expect(entry).toMatchObject({ foodId: chickenId, nutrients: { energyKcal: 297, carbohydrate: 0, fat: null } });
    expect(entry!.nutrients.protein).toBeCloseTo(55.8);
    expect(entry!.profileId).toBeDefined();
    await diary.stepOption(day, chicken, 1);
    expect((await diary.day(day)).entries[0]!.nutrients.energyKcal).toBeCloseTo(313.5);
    // A new label version later does not change what was logged (NUT-10).
    await foods.saveLabel({ ...chickenLabel, energyKcal: 200 }, chickenId);
    expect((await diary.day(day)).entries[0]!.nutrients.energyKcal).toBeCloseTo(313.5);
  });

  it('CHK-2, DL-81: in a "choose one" item, another option is logged as an extra, not a swap', async () => {
    const { diary } = await setup();
    await diary.toggleOption(day, opt('breakfast', 'bread', 'slices'));
    await diary.toggleOption(day, opt('breakfast', 'bread', 'crackers'));
    expect(await amounts(diary)).toEqual(['synthetic bread:2', 'synthetic crackers:unquantified']);
    // A swap is untick, then tick.
    await diary.toggleOption(day, opt('breakfast', 'bread', 'slices'));
    expect(await amounts(diary)).toEqual(['synthetic crackers:unquantified']);
  });

  it('DL-94: a swap from the list removes the logged option and logs the other, once', async () => {
    const { diary } = await setup();
    await diary.toggleOption(day, opt('breakfast', 'bread', 'slices'));
    expect(await diary.swapOption(day, 'slices', opt('breakfast', 'bread', 'crackers'))).toEqual({
      ok: true,
      value: undefined,
    });
    expect(await amounts(diary)).toEqual(['synthetic crackers:unquantified']);
    await diary.swapOption(day, 'slices', opt('breakfast', 'bread', 'crackers')); // already there: nothing
    expect(await amounts(diary)).toEqual(['synthetic crackers:unquantified']);
    expect(await diary.swapOption(day, 'slices', opt('breakfast', 'bread', 'nope'))).toEqual({
      ok: false,
      error: 'notInPlan',
    });
  });

  it('PLN-14: a composite option logs one entry per part', async () => {
    const { diary } = await setup();
    await diary.toggleOption(day, opt('breakfast', 'spread', 'combo'));
    expect(await amounts(diary)).toEqual(['synthetic cheese:30', 'synthetic vegetables:unlimited']);
    expect(await diary.stepOption(day, opt('breakfast', 'spread', 'combo'), 1)).toEqual({
      ok: false,
      error: 'noStepper',
    });
  });

  it('CHK-15: − / + step in the plan’s unit; a range starts at its lower number; 0 removes the entry', async () => {
    const { diary } = await setup();
    const rice = opt('lunch', 'grain', 'rice');
    await diary.stepOption(day, rice, 1);
    expect(await amounts(diary)).toEqual(['synthetic rice:3']);
    await diary.stepOption(day, rice, 1);
    expect(await amounts(diary)).toEqual(['synthetic rice:4']);
    for (let i = 0; i < 4; i++) await diary.stepOption(day, rice, -1);
    expect(await amounts(diary)).toEqual([]);

    const chicken = opt('lunch', 'grain', 'chicken');
    await diary.stepOption(day, chicken, 1); // an exact amount: + on an unlogged row logs the amount + one step
    expect(await amounts(diary)).toEqual(['synthetic chicken:190']);
    await diary.stepOption(day, rice, 1); // choose one: the rice is an extra; the chicken stays (DL-81)
    expect(await amounts(diary)).toEqual(['synthetic chicken:190', 'synthetic rice:3']);
    await diary.toggleOption(day, chicken);
    expect(await amounts(diary)).toEqual(['synthetic rice:3']);
  });

  it('CHK-6: a meal with nothing logged can be skipped; logging an item clears the skip', async () => {
    const { diary } = await setup();
    await diary.toggleSkip(day, 'lunch');
    expect((await diary.day(day)).skippedMeals).toEqual(['lunch']);
    await diary.toggleSkip(day, 'lunch');
    expect((await diary.day(day)).skippedMeals).toEqual([]);
    await diary.toggleSkip(day, 'lunch');
    await diary.toggleOption(day, opt('lunch', 'grain', 'chicken'));
    expect((await diary.day(day)).skippedMeals).toEqual([]);
    expect(await diary.toggleSkip(day, 'lunch')).toEqual({ ok: false, error: 'mealHasEntries' });
  });

  it('DL-113: an item eaten with another meal counts there for the day; the plan and the entry keep their place', async () => {
    const { diary, bus } = await setup();
    const announced = vi.fn();
    bus.subscribe(['diary'], announced);
    const spread = { fromMealKey: 'breakfast', componentKey: 'spread' };
    expect(await diary.moveItem(day, spread, 'lunch')).toEqual({ ok: true, value: undefined });
    expect(announced).toHaveBeenCalledTimes(1);
    expect((await diary.day(day)).moves).toEqual([{ ...spread, toMealKey: 'lunch' }]);
    expect((await diary.day('2027-01-04' as DiaryDay)).moves).toEqual([]);
    await diary.toggleOption(day, opt('breakfast', 'spread', 'combo'));
    const view = await diary.day(day);
    expect(view.entries.every((e) => e.plan?.mealKey === 'breakfast')).toBe(true);
    // The spread is lunch's now: lunch cannot be skipped, breakfast (nothing of its own logged) can.
    expect(await diary.toggleSkip(day, 'lunch')).toEqual({ ok: false, error: 'mealHasEntries' });
    expect(await diary.toggleSkip(day, 'breakfast')).toEqual({ ok: true, value: undefined });
    await diary.toggleSkip(day, 'breakfast');
    const states = async () => (await diary.period(day, day)).days[0]?.meals.map((m) => m.state);
    expect(await states()).toEqual(['notStarted', 'partial']);
    // Back to breakfast: the move is gone.
    await diary.moveItem(day, spread, 'breakfast');
    expect((await diary.day(day)).moves).toEqual([]);
    expect(await states()).toEqual(['partial', 'notStarted']);
  });

  it('DL-113: a move must name an item of its meal and a meal of the day, on a day that has come', async () => {
    const { diary } = await setup();
    expect(await diary.moveItem(day, { fromMealKey: 'breakfast', componentKey: 'grain' }, 'lunch')).toEqual({
      ok: false,
      error: 'notInPlan',
    });
    expect(await diary.moveItem(day, { fromMealKey: 'breakfast', componentKey: 'spread' }, 'supper')).toEqual({
      ok: false,
      error: 'notInPlan',
    });
    expect(
      await diary.moveItem('2027-01-06' as DiaryDay, { fromMealKey: 'breakfast', componentKey: 'spread' }, 'lunch'),
    ).toEqual({ ok: false, error: 'future' });
    expect((await diary.day(day)).moves).toEqual([]);
  });

  it('CHK-14: "eaten out" replaces the meal’s items, and can be unticked', async () => {
    const { diary } = await setup();
    await diary.toggleSkip(day, 'lunch');
    await diary.toggleEatenOut(day, 'lunch');
    const view = await diary.day(day);
    expect(view.skippedMeals).toEqual([]);
    expect(view.entries).toMatchObject([{ kind: 'eatenOut', foodName: 'Lunch', plan: { mealKey: 'lunch' } }]);
    await diary.toggleEatenOut(day, 'lunch');
    expect((await diary.day(day)).entries).toEqual([]);
    await diary.toggleOption(day, opt('breakfast', 'bread', 'slices'));
    await diary.toggleOption(day, opt('lunch', 'grain', 'chicken'));
    expect(await diary.toggleEatenOut(day, 'lunch')).toEqual({ ok: false, error: 'mealHasEntries' });
  });

  it('earlier days can be filled in; future days, unknown items and days without a plan are refused', async () => {
    const { diary } = await setup();
    const yesterday = '2027-01-04' as DiaryDay;
    await diary.toggleOption(yesterday, opt('breakfast', 'bread', 'slices'));
    expect((await diary.day(yesterday)).entries).toHaveLength(1);
    expect((await diary.day(day)).entries).toEqual([]);
    expect(await diary.toggleOption('2027-01-06' as DiaryDay, opt('breakfast', 'bread', 'slices'))).toEqual({
      ok: false,
      error: 'future',
    });
    expect(await diary.toggleOption(day, opt('breakfast', 'bread', 'nope'))).toEqual({ ok: false, error: 'notInPlan' });
    expect(await diary.toggleSkip(day, 'dinner')).toEqual({ ok: false, error: 'notInPlan' });
    expect(await diary.toggleOption('2026-12-31' as DiaryDay, opt('breakfast', 'bread', 'slices'))).toEqual({
      ok: false,
      error: 'noPlan',
    });
  });

  it('DL-31: a checkmark survives an edit of the plan, since the copy keeps the keys', async () => {
    const { diary, plans, versionId } = await setup();
    await diary.toggleOption(day, opt('breakfast', 'bread', 'slices'));
    const copy = await plans.editCopy(versionId!);
    await plans.activate(copy!);
    const view = await diary.day(day);
    expect(view.plan?.version.id).toBe(copy);
    expect(view.entries).toHaveLength(1);
    await diary.toggleOption(day, opt('breakfast', 'bread', 'slices'));
    expect((await diary.day(day)).entries).toEqual([]);
  });

  it('removeEntry deletes one entry; an unknown id changes nothing', async () => {
    const { diary } = await setup();
    await diary.toggleOption(day, opt('breakfast', 'spread', 'combo'));
    const [first] = (await diary.day(day)).entries;
    await diary.removeEntry(day, first!.id);
    await diary.removeEntry(day, 'missing' as Id);
    expect(await amounts(diary)).toEqual(['synthetic vegetables:unlimited']);
  });

  it('DL-73: what was logged stays when its plan is deleted', async () => {
    const { diary, plans, versionId } = await setup();
    await diary.toggleOption(day, opt('breakfast', 'bread', 'slices'));
    await plans.deletePlan((await plans.getVersion(versionId!))!.plan.id);
    const view = await diary.day(day);
    expect(view.plan).toBeNull();
    expect(view.entries.map((e) => e.foodName)).toEqual(['synthetic bread']);
  });

  it('with no plan in force, the day has no plan', async () => {
    const { diary } = await setup(false);
    expect((await diary.day()).plan).toBeNull();
    expect(await diary.toggleSkip(day, 'lunch')).toEqual({ ok: false, error: 'noPlan' });
  });
});

describe('foods outside the plan (CHK-4, CHK-5, DL-90)', () => {
  const grams = (value: number) => ({ kind: 'amount', amount: { kind: 'exact', value }, unit: g }) as const;
  const cups = (value: number) =>
    ({
      kind: 'amount',
      amount: { kind: 'exact', value },
      unit: { kind: 'household', id: 'cup', label: 'כוס' },
    }) as const;

  async function withRice() {
    const s = await setup(true, true);
    const rice = await s.foods.useReference('1'); // synthetic cooked rice, 130 kcal per 100 g, a cup = 160 g
    if (!rice.ok) throw new Error('no rice');
    return { ...s, riceId: rice.value.food.id };
  }

  it('CHK-4: a food eaten instead of an item is a substitution, with nutrients, and the item counts as done', async () => {
    const { diary, riceId } = await withRice();
    expect(
      await diary.addFood(day, { kind: 'instead', mealKey: 'lunch', componentKey: 'grain' }, riceId, cups(1)),
    ).toEqual({
      ok: true,
      value: undefined,
    });
    const [entry] = (await diary.day(day)).entries;
    expect(entry).toMatchObject({
      kind: 'substitution',
      plan: { mealKey: 'lunch', componentKey: 'grain' },
      foodName: 'אורז לבן, מבושל',
      foodId: riceId,
      nutrients: { energyKcal: 208 },
    });
    expect(entry?.plan && 'optionKey' in entry.plan).toBe(false);
    expect(entry?.prescribed).toBeUndefined();
  });

  it('CHK-5: a food added to a meal, and one eaten outside meals (no plan needed for a snack)', async () => {
    const { diary, riceId } = await withRice();
    await diary.addFood(day, { kind: 'meal', mealKey: 'breakfast' }, riceId, grams(50));
    await diary.addFood(day, { kind: 'snack' }, riceId, grams(100));
    const entries = (await diary.day(day)).entries;
    expect(entries.map((e) => [e.kind, e.plan?.mealKey ?? null, e.nutrients['energyKcal']])).toEqual([
      ['unplanned', 'breakfast', 65],
      ['unplanned', null, 130],
    ]);
    // A skip is cleared by a food added to that meal, as by a ticked item.
    const plain = await setup(false);
    const snackFood = await plain.foods.useReference('3');
    if (!snackFood.ok) throw new Error('no food');
    expect(await plain.diary.addFood(day, { kind: 'snack' }, snackFood.value.food.id, grams(15))).toEqual({
      ok: true,
      value: undefined,
    });
    expect(
      await plain.diary.addFood(day, { kind: 'meal', mealKey: 'lunch' }, snackFood.value.food.id, grams(15)),
    ).toEqual({
      ok: false,
      error: 'noPlan',
    });
  });

  it('an amount that does not convert leaves nutrients unknown; nonsense, the future and unknown places are refused', async () => {
    const { diary, riceId } = await withRice();
    const spoons = { kind: 'amount', amount: { kind: 'exact', value: 2 }, unit: tbsp } as const;
    await diary.addFood(day, { kind: 'snack' }, riceId, spoons);
    expect((await diary.day(day)).entries[0]?.nutrients).toEqual({});
    expect(await diary.addFood(day, { kind: 'snack' }, riceId, grams(-5))).toEqual({ ok: false, error: 'badAmount' });
    expect(await diary.addFood('2027-01-06' as DiaryDay, { kind: 'snack' }, riceId, grams(5))).toEqual({
      ok: false,
      error: 'future',
    });
    const unknown = formatUuidV7(1, new Uint8Array(10)) as Id;
    expect(await diary.addFood(day, { kind: 'snack' }, unknown, grams(5))).toEqual({ ok: false, error: 'noFood' });
    expect(
      await diary.addFood(day, { kind: 'instead', mealKey: 'lunch', componentKey: 'nope' }, riceId, grams(5)),
    ).toEqual({
      ok: false,
      error: 'notInPlan',
    });
    expect(await diary.addFood(day, { kind: 'meal', mealKey: 'nope' }, riceId, grams(5))).toEqual({
      ok: false,
      error: 'notInPlan',
    });
  });

  it('CHK-13: the product and amount of "a portion", kept for the next tap; − / + leave it alone', async () => {
    const { diary, riceId, chickenId } = await withRice();
    const crackers = opt('breakfast', 'bread', 'crackers');
    const yesterday = '2027-01-04' as DiaryDay;
    await diary.toggleOption(yesterday, crackers);
    const [first] = (await diary.day(yesterday)).entries;
    expect(first).toMatchObject({ foodName: 'synthetic crackers', actual: { quantity: { kind: 'unquantified' } } });
    expect(await diary.setProduct(yesterday, first!.id, riceId, grams(100))).toEqual({ ok: true, value: undefined });
    expect((await diary.day(yesterday)).entries[0]).toMatchObject({
      foodName: 'אורז לבן, מבושל',
      foodId: riceId,
      prescribed: { kind: 'unquantified' },
      actual: { quantity: grams(100) },
      nutrients: { energyKcal: 130 },
    });
    // One tap the next day starts from it.
    await diary.toggleOption(day, crackers);
    expect((await diary.day(day)).entries[0]).toMatchObject({
      foodName: 'אורז לבן, מבושל',
      foodId: riceId,
      actual: { quantity: grams(100) },
      nutrients: { energyKcal: 130 },
    });
    // Refused: no amount, an unplanned entry, an unknown food.
    const [today] = (await diary.day(day)).entries;
    expect(await diary.setProduct(day, today!.id, riceId, { kind: 'unquantified' })).toEqual({
      ok: false,
      error: 'badAmount',
    });
    const unknown = formatUuidV7(1, new Uint8Array(10)) as Id;
    expect(await diary.setProduct(day, today!.id, unknown, grams(5))).toEqual({ ok: false, error: 'noFood' });
    await diary.addFood(day, { kind: 'snack' }, riceId, grams(50));
    const snack = (await diary.day(day)).entries.find((e) => e.kind === 'unplanned');
    expect(await diary.setProduct(day, snack!.id, riceId, grams(5))).toEqual({ ok: false, error: 'notFound' });
    // Another product for a part with an amount: − / + no longer apply to it.
    const chicken = opt('lunch', 'grain', 'chicken');
    await diary.toggleOption(day, chicken);
    const logged = (await diary.day(day)).entries.find((e) => e.foodId === chickenId);
    await diary.setProduct(day, logged!.id, riceId, cups(1));
    expect(await diary.stepOption(day, chicken, 1)).toEqual({ ok: false, error: 'noStepper' });
  });

  it('DL-99: in a new plan, the same words start from the product used in the previous one', async () => {
    const { diary, plans, riceId } = await withRice();
    const yesterday = '2027-01-04' as DiaryDay;
    await diary.toggleOption(yesterday, opt('breakfast', 'bread', 'crackers'));
    await diary.setProduct(yesterday, (await diary.day(yesterday)).entries[0]!.id, riceId, grams(100));
    // A new plan from today: the same crackers, under other keys.
    const renamed = JSON.parse(JSON.stringify(template).replace('"key":"crackers"', '"key":"crackers-2"'));
    const next = await plans.createDraft({
      name: 'Next',
      source: { kind: 'manual' },
      instructions: [],
      dayTemplates: [renamed],
    });
    await plans.activate(next);
    await diary.toggleOption(day, opt('breakfast', 'bread', 'crackers-2'));
    expect((await diary.day(day)).entries[0]).toMatchObject({ foodId: riceId, actual: { quantity: grams(100) } });
  });

  it('DL-101: a food linked since gives its values to earlier entries that had none; entries with values stay', async () => {
    const { diary, plans, foods, versionId } = await setup();
    const chicken = opt('lunch', 'grain', 'chicken');
    const link = async (foodId: Id) => {
      const copy = await plans.editCopy(versionId!);
      const draft = (await plans.getVersion(copy!))!.version;
      const dayTemplates = JSON.parse(
        JSON.stringify(draft.dayTemplates).replace(
          /"foodText":"synthetic chicken"(,"foodId":"[^"]*")?/,
          `"foodText":"synthetic chicken","foodId":"${foodId}"`,
        ),
      );
      await plans.saveDraft({ ...draft, dayTemplates });
      await plans.activate(copy!);
    };
    await diary.toggleOption('2027-01-03' as DiaryDay, chicken);
    await diary.toggleOption('2027-01-03' as DiaryDay, opt('breakfast', 'bread', 'slices')); // never linked
    const a = await foods.saveLabel(chickenLabel);
    await link(a.ok ? a.value.food.id : ('' as Id));
    const kcal = async (d: string) =>
      (await diary.day(d as DiaryDay)).entries.map((e) => `${e.foodName}:${e.nutrients.energyKcal ?? '?'}`);
    expect(await kcal('2027-01-03')).toEqual(['synthetic chicken:297', 'synthetic bread:?']);
    // Logged today with the link: values. Then another food is linked: today's entry keeps what it had.
    await diary.toggleOption(day, chicken);
    const b = await foods.saveLabel({ ...chickenLabel, name: 'other chicken', energyKcal: 200 });
    await link(b.ok ? b.value.food.id : ('' as Id));
    expect(await kcal('2027-01-05')).toEqual(['synthetic chicken:297']);
    expect(await kcal('2027-01-03')).toEqual(['synthetic chicken:297', 'synthetic bread:?']);
  });

  it('CHK-10: the amount can be changed later and the nutrients follow; planned entries are not changed here', async () => {
    const { diary, riceId } = await withRice();
    await diary.addFood(day, { kind: 'meal', mealKey: 'lunch' }, riceId, grams(100));
    const [entry] = (await diary.day(day)).entries;
    expect(await diary.setAmount(day, entry!.id, grams(200))).toEqual({ ok: true, value: undefined });
    expect((await diary.day(day)).entries[0]).toMatchObject({ nutrients: { energyKcal: 260 } });
    expect(await diary.setAmount(day, entry!.id, grams(0))).toEqual({ ok: false, error: 'badAmount' });
    await diary.toggleOption(day, opt('breakfast', 'bread', 'slices'));
    const planned = (await diary.day(day)).entries.find((e) => e.kind === 'planned');
    expect(await diary.setAmount(day, planned!.id, grams(10))).toEqual({ ok: false, error: 'notFound' });
    await diary.removeEntry(day, entry!.id);
    expect(await diary.setAmount(day, entry!.id, grams(10))).toEqual({ ok: false, error: 'notFound' });
  });
});
