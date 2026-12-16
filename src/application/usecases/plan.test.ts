// Plan use cases with in-memory storage (PLN-1…PLN-6, IMP-6). Synthetic plan content only.
import { describe, expect, it, vi } from 'vitest';
import { memoryReferenceCatalog } from '../../adapters/catalog/memoryCatalog';
import { memoryStorage } from '../../adapters/persistence/memory/unitOfWork';
import type { DayTemplate } from '../../domain/plan/plan';
import type { DiaryDay } from '../../domain/shared/diaryDay';
import { formatUuidV7, type Id } from '../../domain/shared/id';
import { ChangeBus } from '../changes';
import type { Clock } from '../ports';
import { foodUseCases } from './foods';
import { planUseCases, type DraftInput } from './plan';
import { profileUseCases } from './profile';

async function setup() {
  // 2027-01-05 is a Tuesday.
  const clock: Clock = { now: () => new Date('2027-01-05T08:00:00Z'), utcOffsetMinutes: () => 120 };
  let n = 0;
  const ids = { next: () => formatUuidV7(1_700_000_000_000 + n++, new Uint8Array(10)) };
  const { uow } = memoryStorage();
  const bus = new ChangeBus();
  const storage = { status: async () => ({ persisted: true }), request: async () => true };
  const profile = profileUseCases({ uow, clock, ids, storage, bus });
  await profile.completeOnboarding({ units: 'metric', locale: 'he', weightDevice: 'homeScale', goal: 'cut' });
  const foods = foodUseCases({ uow, clock, ids, bus, catalog: memoryReferenceCatalog([]) });
  return { plans: planUseCases({ uow, clock, ids, bus }), foods, bus };
}

const template = (key: string, weekdays: number[], foodText = 'synthetic oats'): DayTemplate => ({
  key,
  name: key,
  weekdays,
  meals: [
    {
      key: 'breakfast',
      name: 'Breakfast',
      optional: false,
      allowEatenOut: false,
      components: [
        {
          key: 'c1',
          selection: { kind: 'chooseOne' },
          options: [
            {
              key: 'o1',
              parts: [
                { foodText, quantity: { kind: 'amount', amount: { kind: 'exact', value: 40 }, unit: { kind: 'g' } } },
              ],
              constraints: [],
            },
          ],
        },
      ],
    },
  ],
});

const draft = (overrides: Partial<DraftInput> = {}): DraftInput => ({
  name: 'Synthetic plan',
  source: { kind: 'import', ocrEngineVersion: 'tesseract.js 7.0.0' },
  instructions: ['synthetic instruction'],
  dayTemplates: [template('regular', [0, 1, 2, 3, 4, 6]), template('friday', [5])],
  ...overrides,
});

describe('plan use cases', () => {
  it('IMP-3 → PLN-4: an imported draft, once activated, is the plan for today', async () => {
    const { plans } = await setup();
    expect(await plans.forDay()).toBeNull();
    const versionId = await plans.createDraft(draft());
    expect((await plans.drafts()).map((d) => d.version.id)).toEqual([versionId]);

    expect(await plans.activate(versionId)).toEqual({ ok: true, value: undefined });
    const today = await plans.forDay();
    expect(today?.day).toBe('2027-01-05');
    expect(today?.version.status).toBe('final');
    expect(today?.template?.key).toBe('regular');
    expect((await plans.forDay('2027-01-08' as DiaryDay))?.template?.key).toBe('friday');
    expect(await plans.drafts()).toEqual([]);
  });

  it('IMP-6: a draft with problems cannot be activated, and says where', async () => {
    const { plans } = await setup();
    const versionId = await plans.createDraft(draft({ dayTemplates: [template('regular', [0, 1, 2, 3, 4, 6], '')] }));
    const r = await plans.activate(versionId);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error).toEqual([
      { code: 'emptyFoodText', at: 't0.m0.c0.o0.p0' },
      { code: 'weekdayNotCovered', at: 'weekday:5' },
    ]);
    expect(await plans.forDay()).toBeNull();
  });

  it('PLN-2/PLN-3: a draft can be edited; a final version cannot', async () => {
    const { plans } = await setup();
    const versionId = await plans.createDraft(draft({ dayTemplates: [template('all', [0, 1, 2, 3, 4, 5])] }));
    const loaded = await plans.getVersion(versionId);
    if (!loaded) throw new Error('missing');
    const fixed = { ...loaded.version, dayTemplates: [template('all', [0, 1, 2, 3, 4, 5, 6])] };
    expect(await plans.saveDraft(fixed, 'Renamed plan')).toEqual({ ok: true, value: undefined });
    expect((await plans.getVersion(versionId))?.plan.name).toBe('Renamed plan');
    expect((await plans.activate(versionId)).ok).toBe(true);
    expect(await plans.saveDraft(fixed)).toEqual({ ok: false, error: 'notDraft' });
  });

  it('PLN-6: activating a new plan archives the previous one; history keeps the old version', async () => {
    const { plans } = await setup();
    const first = await plans.createDraft(draft({ name: 'First' }));
    await plans.activate(first, '2027-01-01' as DiaryDay);
    const second = await plans.createDraft(draft({ name: 'Second' }));
    await plans.activate(second, '2027-01-05' as DiaryDay);

    expect((await plans.forDay('2027-01-04' as DiaryDay))?.plan.name).toBe('First');
    const now = await plans.forDay('2027-01-05' as DiaryDay);
    expect(now?.plan.name).toBe('Second');
    expect((await plans.getVersion(first))?.plan.archivedAt).toBeDefined();
    expect(now?.plan.archivedAt).toBeUndefined();
  });

  it('a discarded draft disappears, and announces the change', async () => {
    const { plans, bus } = await setup();
    const announced = vi.fn();
    bus.subscribe(['plan'], announced);
    const versionId = await plans.createDraft(draft());
    await plans.discardDraft(versionId);
    expect(await plans.getVersion(versionId)).toBeUndefined();
    expect(await plans.drafts()).toEqual([]);
    expect(announced).toHaveBeenCalledTimes(2);
  });

  it('PLN-15: editing an active plan makes one draft copy; the active version stays as it was', async () => {
    const { plans } = await setup();
    const first = await plans.createDraft(draft());
    await plans.activate(first);
    const copy = await plans.editCopy(first);
    if (!copy) throw new Error('no copy');
    expect(await plans.editCopy(first)).toBe(copy);
    const got = await plans.getVersion(copy);
    expect(got?.version).toMatchObject({ status: 'draft', number: 2, basedOnVersionId: first });
    expect(got?.inForce).toBe(true);
    expect((await plans.getVersion(first))?.inForce).toBe(true);
    expect((await plans.forDay())?.version.id).toBe(first);
    expect(await plans.editCopy('missing' as Id)).toBeUndefined();
  });

  it('DL-103: an edit copy holds pending changes only when it says something else, until they are saved', async () => {
    const { plans } = await setup();
    const first = await plans.createDraft(draft());
    await plans.activate(first);
    const copy = await plans.editCopy(first);
    const loaded = copy && (await plans.getVersion(copy));
    if (!copy || !loaded) throw new Error('no copy');
    expect(await plans.pendingEdit()).toBeNull();
    await plans.saveDraft(loaded.version);
    expect(await plans.pendingEdit()).toBeNull();
    await plans.saveDraft({
      ...loaded.version,
      dayTemplates: [template('all', [0, 1, 2, 3, 4, 5, 6], 'synthetic rice')],
    });
    expect(await plans.pendingEdit()).toMatchObject({ versionId: copy });
    expect((await plans.activate(copy)).ok).toBe(true);
    expect(await plans.pendingEdit()).toBeNull();
  });

  it('DL-91: an alternative is kept in a new version from that day, on the same item of other days and in a draft', async () => {
    const { plans, foods } = await setup();
    const saved = await foods.saveLabel({
      name: 'synthetic quinoa',
      basisUnit: 'g',
      energyKcal: 120,
      protein: 4,
      carbohydrate: 21,
      fat: 2,
      servings: [],
    });
    if (!saved.ok) throw new Error('not saved');
    const foodId = saved.value.food.id;
    const first = await plans.createDraft(draft());
    await plans.activate(first, '2027-01-01' as DiaryDay);
    const open = await plans.editCopy(first);
    const grams = (value: number) =>
      ({ kind: 'amount', amount: { kind: 'exact', value }, unit: { kind: 'g' } }) as const;
    const input = {
      day: '2027-01-04' as DiaryDay,
      mealKey: 'breakfast',
      componentKey: 'c1',
      foodId,
      quantity: grams(50),
    };

    const added = await plans.addAlternative({ ...input, foodText: ' quinoa ', category: 'carb' });
    if (!added.ok) throw new Error(added.error);
    const now = await plans.forDay();
    expect(now?.version).toMatchObject({ status: 'final', number: 3, basedOnVersionId: first });
    const items = now?.version.dayTemplates.map((t) => t.meals[0]?.components[0]?.options ?? []) ?? [];
    expect(items.map((o) => o.map((x) => x.parts[0]?.foodText))).toEqual([
      ['synthetic oats', 'quinoa'],
      ['synthetic oats', 'quinoa'], // Friday has the same item
    ]);
    expect(now?.version.dayTemplates[0]?.meals[0]?.components[0]?.category).toBe('carb');
    expect(items[0]?.[1]).toMatchObject({ key: added.value.optionKey, addedOn: '2027-01-04' });
    expect((await plans.forDay('2027-01-04' as DiaryDay))?.version.id).toBe(now?.version.id);
    expect((await plans.forDay('2027-01-03' as DiaryDay))?.version.id).toBe(first);
    const draftCopy = open && (await plans.getVersion(open));
    expect(draftCopy?.version.dayTemplates[0]?.meals[0]?.components[0]?.options).toHaveLength(2);

    expect(await plans.addAlternative({ ...input, quantity: grams(0) })).toEqual({ ok: false, error: 'badAmount' });
    expect(await plans.addAlternative({ ...input, day: '2027-01-06' as DiaryDay })).toEqual({
      ok: false,
      error: 'future',
    });
    expect(await plans.addAlternative({ ...input, day: '2026-12-01' as DiaryDay })).toEqual({
      ok: false,
      error: 'noPlan',
    });
    expect(await plans.addAlternative({ ...input, foodId: 'missing' as Id })).toEqual({ ok: false, error: 'noFood' });
    expect(await plans.addAlternative({ ...input, componentKey: 'nope' })).toEqual({ ok: false, error: 'notInPlan' });

    // A day under an older plan than today's: the alternative would not reach today, so it is refused.
    const second = await plans.createDraft(draft({ name: 'Second' }));
    await plans.activate(second);
    expect(await plans.addAlternative(input)).toEqual({ ok: false, error: 'notCurrent' });
  });

  it('DL-93: targets are set from today in a new version, reach an open draft, and carry over to a new plan', async () => {
    const { plans } = await setup();
    expect(await plans.setTargets({})).toEqual({ ok: false, error: 'noPlan' });
    const first = await plans.createDraft(draft());
    await plans.activate(first, '2027-01-01' as DiaryDay);
    const open = await plans.editCopy(first);
    const targets = {
      energyKcal: { ideal: 1800, source: 'manual' },
      protein: { min: 90, max: 110, source: 'manual' },
    } as const;
    expect(await plans.setTargets({ protein: { min: 110, max: 90, source: 'manual' } })).toEqual({
      ok: false,
      error: 'badTarget',
    });
    expect(await plans.setTargets({ fat: { ideal: -1, source: 'manual' } })).toEqual({ ok: false, error: 'badTarget' });
    expect(await plans.setTargets(targets)).toEqual({ ok: true, value: undefined });
    const now = await plans.forDay();
    expect(now?.version).toMatchObject({ status: 'final', number: 3, targets });
    expect((await plans.forDay('2027-01-04' as DiaryDay))?.version.targets).toEqual({}); // yesterday keeps its own
    expect(open && (await plans.getVersion(open))?.version.targets).toEqual(targets);

    // A new plan (a new PDF) without targets keeps the ones in force; one with its own keeps its own.
    const second = await plans.createDraft(draft({ name: 'Second' }));
    await plans.activate(second);
    expect((await plans.forDay())?.version.targets).toEqual(targets);
    const third = await plans.createDraft(draft({ name: 'Third', targets: { fat: { max: 60, source: 'dietitian' } } }));
    await plans.activate(third);
    expect((await plans.forDay())?.version.targets).toEqual({ fat: { max: 60, source: 'dietitian' } });
  });

  it('IMP-7: an import links the foods linked before to the same words; a deleted food or a manual draft does not', async () => {
    const { plans, foods } = await setup();
    const label = { basisUnit: 'g', energyKcal: 380, protein: 13, carbohydrate: 60, fat: 7, servings: [] } as const;
    const oats = await foods.saveLabel({ ...label, name: 'synthetic oats' });
    if (!oats.ok) throw new Error('not saved');
    const linked = (foodText: string) =>
      JSON.parse(
        JSON.stringify(template('regular', [0, 1, 2, 3, 4, 5, 6], foodText)).replace(
          `"foodText":"${foodText}"`,
          `"foodText":"${foodText}","foodId":"${oats.value.food.id}"`,
        ),
      ) as DayTemplate;
    // An earlier plan, deleted since, linked the oats.
    const first = await plans.createDraft(draft({ dayTemplates: [linked('Synthetic  Oats')] }));
    await plans.activate(first);
    const firstPlan = (await plans.getVersion(first))?.plan.id;
    if (firstPlan) await plans.deletePlan(firstPlan);
    const partOf = async (id: Id) =>
      (await plans.getVersion(id))?.version.dayTemplates[0]?.meals[0]?.components[0]?.options[0]?.parts[0];
    // The same words, written another way, are linked in the next import.
    const second = await plans.createDraft(
      draft({ dayTemplates: [template('regular', [0, 1, 2, 3, 4, 5, 6], 'synthetic oats')] }),
    );
    expect((await partOf(second))?.foodId).toBe(oats.value.food.id);
    // Other words are not; a manual draft is not touched.
    const third = await plans.createDraft(draft({ dayTemplates: [template('regular', [1], 'synthetic rice')] }));
    expect((await partOf(third))?.foodId).toBeUndefined();
    const manual = await plans.createDraft(draft({ source: { kind: 'manual' } }));
    expect((await partOf(manual))?.foodId).toBeUndefined();
  });

  it('DL-99: a new import gives exactly its own menu: no alternatives or "by portion" marks from the plan before', async () => {
    const { plans } = await setup();
    const current = template('regular', [0, 1, 2, 3, 4, 5, 6]);
    const meal = current.meals[0];
    const item = meal?.components[0];
    const first = item?.options[0];
    if (!meal || !item || !first) throw new Error('no item');
    const added = { ...first, key: 'mine', addedOn: '2027-01-04' as DiaryDay };
    const old: DayTemplate = {
      ...current,
      meals: [{ ...meal, byPortion: true, components: [{ ...item, options: [...item.options, added] }] }],
    };
    await plans.activate(await plans.createDraft(draft({ dayTemplates: [old] })));
    const imported = await plans.createDraft(draft({ dayTemplates: [template('new', [1, 2])] }));
    const got = (await plans.getVersion(imported))?.version.dayTemplates[0]?.meals[0];
    expect(got?.byPortion).toBeUndefined();
    expect(got?.components[0]?.options.map((o) => o.key)).toEqual(['o1']);
  });

  it('a new draft is not in force yet', async () => {
    const { plans } = await setup();
    expect((await plans.getVersion(await plans.createDraft(draft())))?.inForce).toBe(false);
  });

  it('DL-73: deleting the plan in force brings back the one before it, with no drafts or images left', async () => {
    const { plans, bus } = await setup();
    const first = await plans.createDraft(draft({ name: 'First' }));
    await plans.activate(first, '2027-01-01' as DiaryDay);
    const second = await plans.createDraft(draft({ name: 'Second', pageImages: [new Uint8Array([1, 2, 3])] }));
    await plans.activate(second);
    const copy = await plans.editCopy(second);
    if (!copy) throw new Error('no copy');
    const announced = vi.fn();
    bus.subscribe(['plan'], announced);

    const plan = (await plans.getVersion(second))?.plan;
    if (!plan) throw new Error('missing');
    await plans.deletePlan(plan.id);
    expect(announced).toHaveBeenCalledTimes(1);
    expect((await plans.forDay())?.plan.name).toBe('First');
    expect(await plans.getVersion(second)).toBeUndefined();
    expect(await plans.getVersion(copy)).toBeUndefined();
    expect(await plans.pageImages(second)).toEqual([]);
    expect(await plans.drafts()).toEqual([]);

    const firstPlan = (await plans.getVersion(first))?.plan;
    if (!firstPlan) throw new Error('missing');
    await plans.deletePlan(firstPlan.id);
    expect(await plans.forDay()).toBeNull();
    await plans.deletePlan(firstPlan.id); // already deleted: nothing happens
    await plans.deletePlan('missing' as Id);
  });
});
