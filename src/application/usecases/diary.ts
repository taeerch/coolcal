/**
 * Diary use cases for the Today checklist (CHK-1…CHK-15). Each write is one transaction and announces 'diary'.
 * Logging a planned option writes one entry per part (PLN-14) as a snapshot of the plan's food and amount
 * (NFR-6), with the linked food's nutrients (NUT-4). In a "choose one" item, another option is an extra (DL-81).
 * A food from the catalogue can be eaten instead of an item (CHK-4), added to a meal or eaten outside meals
 * (CHK-5, DL-90). Removing is a soft delete.
 */
import { workoutOf } from '../../domain/workout/workout';
import { MAX_MOVES, placementOf, withMove, type ItemMove } from '../../domain/diary/arrange';
import {
  asksProduct,
  chosenProduct,
  lastChoices,
  lastProduct,
  loggedQuantity,
  loggedValue,
  mealEntries,
  optionEntries,
  type DiaryEntry,
  type MealStatus,
} from '../../domain/diary/diary';
import { reportDay, type ReportDay } from '../../domain/diary/report';
import { summarizeDay, type DaySummary } from '../../domain/diary/summary';
import { itemKind, itemReference, type PortionValues } from '../../domain/food/alternative';
import { foodName, nutrientsOf, type NutritionProfile } from '../../domain/food/food';
import type { NutrientValues } from '../../domain/nutrition/nutrients';
import { matchKey } from '../../domain/plan/matches';
import type { Component, ComponentCategory, Meal, OptionPart, PlanOption, PlanVersion } from '../../domain/plan/plan';
import { quantityProblems, type Quantity } from '../../domain/units/quantity';
import { addDays, diaryDayOf, type DiaryDay } from '../../domain/shared/diaryDay';
import type { Id } from '../../domain/shared/id';
import { toInstant } from '../../domain/shared/instant';
import { err, ok, type Result } from '../../domain/shared/result';
import { step } from '../../domain/units/stepper';
import { totalMl } from '../../domain/water/water';
import type { ChangeBus } from '../changes';
import type { Clock, IdGenerator, Repositories, UnitOfWork } from '../ports';
import { planInForce, type PlanForDay } from './plan';

export interface DiaryDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly bus: ChangeBus;
}

/** Everything the Today screen shows for one diary day. */
export interface DayView {
  readonly day: DiaryDay;
  /** The current diary day, so the screen knows whether `day` has ended */
  readonly today: DiaryDay;
  readonly plan: PlanForDay | null;
  /** Live entries, oldest first */
  readonly entries: readonly DiaryEntry[];
  /** Meals skipped on purpose (CHK-6) */
  readonly skippedMeals: readonly string[];
  /** The option logged last for each item in the two weeks before `day`, by "mealKey/componentKey" (DL-91) */
  readonly lastChoices: ReadonlyMap<string, string>;
  /** Items eaten with another meal that day (DL-113) */
  readonly moves: readonly ItemMove[];
}

/** How far back Today looks for the option an item's picker starts at (DL-91). */
const CHOICE_DAYS = 14;

/** How far back one tap looks for the product and amount used last for a part that asks for one (CHK-13). */
const PRODUCT_DAYS = 60;

/** An option of the day's plan, by keys (DL-31). */
export interface OptionRef {
  readonly mealKey: string;
  readonly componentKey: string;
  readonly optionKey: string;
}

export type DiaryProblem =
  'noPlan' | 'notInPlan' | 'future' | 'mealHasEntries' | 'noStepper' | 'noFood' | 'badAmount' | 'notFound' | 'tooMany';

/** Where a food from the catalogue goes: instead of an item, into a meal, or outside meals (CHK-4, CHK-5). */
export type FoodTarget =
  | { readonly kind: 'instead'; readonly mealKey: string; readonly componentKey: string }
  | { readonly kind: 'meal'; readonly mealKey: string }
  | { readonly kind: 'snack' };

export function diaryUseCases({ uow, clock, ids, bus }: DiaryDeps) {
  /** The days from `from` to `to`, none after today and at most 400 (a year and a bit). */
  function daysOf(from: DiaryDay, to: DiaryDay, now: DiaryDay): DiaryDay[] {
    const out: DiaryDay[] = [];
    for (let d = from; d <= to && d <= now && out.length < 400; d = addDays(d, 1)) out.push(d);
    return out;
  }

  /** A day's plan, entries and summary, as History and the report see it. */
  async function dayRecords(r: Repositories, d: DiaryDay, now: DiaryDay) {
    const plan = await planInForce(r, d);
    const meals = plan?.template?.meals ?? [];
    const entries = await r.diary.listEntries(d);
    const skipped = (await r.diary.listMealStatuses(d)).filter((x) => !x.deletedAt).map((x) => x.mealKey);
    const moves = await movesOf(r, d);
    const summary = summarizeDay({
      day: d,
      meals,
      entries,
      skippedMeals: skipped,
      ended: d < now,
      targets: plan?.version.targets ?? {},
      workout: workoutOf(await r.workouts.get(d)),
      moves,
    });
    return { meals, entries, summary, moves };
  }

  /** The day's items moved between meals (DL-113). */
  async function movesOf(r: Repositories, d: DiaryDay): Promise<readonly ItemMove[]> {
    const record = await r.days.get(d);
    return record && !record.deletedAt ? record.moves : [];
  }

  /** A meal's live entries on the day, its moved items counted where they were moved (DL-113). */
  async function entriesOfMeal(r: Repositories, d: DiaryDay, meals: readonly Meal[], mealKey: string) {
    return mealEntries(await r.diary.listEntries(d), mealKey, placementOf(meals, await movesOf(r, d)));
  }

  async function today(r: Repositories): Promise<DiaryDay> {
    const profile = await r.profile.get();
    const at = clock.now();
    return diaryDayOf(at, clock.utcOffsetMinutes(at), profile?.dayStartHour ?? 4);
  }

  async function userId(r: Repositories): Promise<Id> {
    const value = await r.meta.get('userId');
    if (!value) throw new Error('no local user yet: onboarding must come first');
    return value as Id;
  }

  interface Found {
    readonly plan: PlanForDay;
    readonly meal: Meal;
    readonly component?: Component;
    readonly option?: PlanOption;
  }

  /** The plan of `day` and the meal (and option) a request points at. */
  async function locate(
    r: Repositories,
    day: DiaryDay,
    mealKey: string,
    ref?: OptionRef,
  ): Promise<Result<Found, DiaryProblem>> {
    if (day > (await today(r))) return err('future');
    const plan = await planInForce(r, day);
    if (!plan?.template) return err('noPlan');
    const meal = plan.template.meals.find((m) => m.key === mealKey);
    if (!meal) return err('notInPlan');
    if (!ref) return ok({ plan, meal });
    const component = meal.components.find((c) => c.key === ref.componentKey);
    const option = component?.options.find((o) => o.key === ref.optionKey);
    if (!component || !option) return err('notInPlan');
    return ok({ plan, meal, component, option });
  }

  /** Soft-deletes entries (CHK-10). */
  async function remove(r: Repositories, entries: readonly DiaryEntry[]) {
    const at = toInstant(clock.now());
    for (const e of entries) await r.diary.putEntry({ ...e, deletedAt: at, updatedAt: at });
  }

  async function clearSkip(r: Repositories, day: DiaryDay, mealKey: string) {
    const at = toInstant(clock.now());
    for (const s of await r.diary.listMealStatuses(day))
      if (s.mealKey === mealKey && !s.deletedAt) await r.diary.putMealStatus({ ...s, deletedAt: at, updatedAt: at });
  }

  async function lockVersion(r: Repositories, plan: PlanForDay) {
    if (plan.version.lockedAt) return;
    const at = toInstant(clock.now());
    await r.plans.putVersion({ ...plan.version, lockedAt: at, updatedAt: at });
  }

  /**
   * The nutrients of an amount of a part's linked food, at the food's current values, kept in the entry as a
   * snapshot (NFR-6, NUT-10). Without a linked food or a convertible amount they stay unknown (NUT-6).
   */
  async function nutrition(
    r: Repositories,
    part: Pick<OptionPart, 'foodId'>,
    quantity: Quantity,
  ): Promise<{ nutrients: NutrientValues; foodId?: Id; profileId?: Id }> {
    const food = part.foodId ? await r.foods.getFood(part.foodId) : undefined;
    const profile = food && !food.deletedAt ? await r.foods.getProfile(food.currentProfileId) : undefined;
    if (!food || !profile) return { nutrients: {} };
    const values = nutrientsOf(profile, quantity);
    return { nutrients: values.ok ? values.value : {}, foodId: food.id, profileId: profile.id };
  }

  /** Live entries of `day` and the days before it, for the product a part was logged with last (CHK-13). */
  async function recentEntries(r: Repositories, day: DiaryDay): Promise<DiaryEntry[]> {
    const all: DiaryEntry[] = [];
    for (let i = 0; i <= PRODUCT_DAYS; i++) all.push(...(await r.diary.listEntries(addDays(day, -i))));
    return all;
  }

  /**
   * Whether an entry logged a part with the same words as `part` (DL-99), looked up in the version it was logged
   * under: the product used for "a portion of fish" in the previous plan is used in the new one too.
   */
  async function wordsOf(r: Repositories, recent: readonly DiaryEntry[], part: OptionPart) {
    const words = matchKey(part.foodText);
    const versions = new Map<Id, PlanVersion | undefined>();
    const same = new Set<Id>();
    for (const e of recent) {
      const ref = e.plan;
      if (e.kind !== 'planned' || !ref || !('optionKey' in ref)) continue;
      if (!versions.has(ref.versionId)) versions.set(ref.versionId, await r.plans.getVersion(ref.versionId));
      const option = versions
        .get(ref.versionId)
        ?.dayTemplates.find((t) => t.key === ref.templateKey)
        ?.meals.find((m) => m.key === ref.mealKey)
        ?.components.find((c) => c.key === ref.componentKey)
        ?.options.find((o) => o.key === ref.optionKey);
      const was = option?.parts[ref.partIndex];
      if (was && words !== '' && matchKey(was.foodText) === words) same.add(e.id);
    }
    return (e: DiaryEntry) => same.has(e.id);
  }

  /**
   * New entries for every part of an option, at the plan's amount (or `value` for a single-part option). A part
   * that asks for a product (CHK-13) gets the product and amount it was logged with last, if any.
   */
  async function logOption(r: Repositories, day: DiaryDay, found: Required<Found>, value?: number) {
    const { plan, meal, component, option } = found;
    const user = await userId(r);
    const now = clock.now();
    const at = toInstant(now);
    // A meal eaten by portion asks for no product (owner, DL-96).
    const asks = (p: OptionPart) => !meal.byPortion && asksProduct(option, p);
    const recent = option.parts.some(asks) ? await recentEntries(r, day) : [];
    // Another option of a "choose one" item that is already logged is kept: it is an extra on top of the
    // plan, not a swap (owner, DL-81); a swap is untick, then tick.
    for (const [partIndex, part] of option.parts.entries()) {
      const where = { mealKey: meal.key, componentKey: component.key, optionKey: option.key, partIndex };
      const earlier = asks(part) ? lastProduct(recent, where, part, await wordsOf(r, recent, part)) : undefined;
      // A product deleted since is not used again.
      const food = earlier?.foodId ? await r.foods.getFood(earlier.foodId) : undefined;
      const last = food && !food.deletedAt ? earlier : undefined;
      const quantity = last
        ? last.actual.quantity
        : value !== undefined && part.quantity.kind === 'amount'
          ? ({ kind: 'amount', amount: { kind: 'exact', value }, unit: part.quantity.unit } as const)
          : loggedQuantity(part.quantity);
      const entry: DiaryEntry = {
        id: ids.next(),
        userId: user,
        createdAt: at,
        updatedAt: at,
        diaryDay: day,
        loggedAt: at,
        tzOffsetMin: clock.utcOffsetMinutes(now),
        kind: 'planned',
        plan: {
          versionId: plan.version.id,
          templateKey: plan.template?.key ?? '',
          mealKey: meal.key,
          componentKey: component.key,
          optionKey: option.key,
          partIndex,
        },
        foodName: last?.foodName ?? part.foodText,
        prescribed: part.quantity,
        actual: { quantity },
        ...(await nutrition(r, last ?? part, quantity)),
      };
      await r.diary.putEntry(entry);
    }
    await clearSkip(r, day, meal.key);
    await lockVersion(r, plan);
  }

  const write = async <T>(work: (r: Repositories) => Promise<Result<T, DiaryProblem>>) => {
    const result = await uow.write(work);
    if (result.ok) bus.publish(['diary']);
    return result;
  };

  return {
    /** The day to show (default today), its plan and what was logged (CHK-1). */
    async day(day?: DiaryDay): Promise<DayView> {
      return uow.read(async (r) => {
        const now = await today(r);
        const d = day ?? now;
        const entries = (await r.diary.listEntries(d)).filter((e) => !e.deletedAt);
        const skippedMeals = (await r.diary.listMealStatuses(d)).filter((s) => !s.deletedAt).map((s) => s.mealKey);
        const earlier: DiaryEntry[] = [];
        for (let i = 1; i <= CHOICE_DAYS; i++) earlier.push(...(await r.diary.listEntries(addDays(d, -i))));
        return {
          day: d,
          today: now,
          plan: await planInForce(r, d),
          entries,
          skippedMeals,
          lastChoices: lastChoices(earlier),
          moves: await movesOf(r, d),
        };
      });
    },

    /** The current diary day and the user's first day of the week, for History's weeks (DIA-3). */
    async calendar(): Promise<{ today: DiaryDay; weekStart: number }> {
      return uow.read(async (r) => ({ today: await today(r), weekStart: (await r.profile.get())?.weekStart ?? 0 }));
    },

    /**
     * The days from `from` to `to` (both included, none after today), each summed up for History (DIA-1, DIA-3):
     * its totals, its meals' states and the targets in force that day.
     */
    async period(from: DiaryDay, to: DiaryDay): Promise<{ today: DiaryDay; days: DaySummary[] }> {
      return uow.read(async (r) => {
        const now = await today(r);
        const days: DaySummary[] = [];
        for (const d of daysOf(from, to, now)) days.push((await dayRecords(r, d, now)).summary);
        return { today: now, days };
      });
    },

    /**
     * The days from `from` to `to` for the dietitian report (DAT-7, DAT-3): each day's summary, its meals with
     * what was eaten in each, the foods outside meals and the water. Only that range is read.
     */
    async report(from: DiaryDay, to: DiaryDay): Promise<{ today: DiaryDay; days: ReportDay[] }> {
      return uow.read(async (r) => {
        const now = await today(r);
        const days: ReportDay[] = [];
        for (const d of daysOf(from, to, now)) {
          const { summary, meals, entries, moves } = await dayRecords(r, d, now);
          days.push(reportDay({ summary, meals, entries, moves, waterMl: totalMl(await r.water.listDay(d)) }));
        }
        return { today: now, days };
      });
    },

    /** One tap on an option: logs it at the plan's amount, or, if it is logged, removes it (CHK-2, CHK-10). */
    async toggleOption(day: DiaryDay, ref: OptionRef): Promise<Result<void, DiaryProblem>> {
      return write(async (r) => {
        const found = await locate(r, day, ref.mealKey, ref);
        if (!found.ok) return found;
        const logged = optionEntries(await r.diary.listEntries(day), ref.componentKey, ref.optionKey);
        if (logged.length > 0) await remove(r, logged);
        else await logOption(r, day, found.value as Required<Found>);
        return ok(undefined);
      });
    },

    /**
     * A swap from the item's list (owner, DL-94): the option logged as `fromKey` is removed and `ref` is logged at
     * the plan's amount, in one step.
     */
    async swapOption(day: DiaryDay, fromKey: string, ref: OptionRef): Promise<Result<void, DiaryProblem>> {
      return write(async (r) => {
        const found = await locate(r, day, ref.mealKey, ref);
        if (!found.ok) return found;
        const entries = await r.diary.listEntries(day);
        if (optionEntries(entries, ref.componentKey, ref.optionKey).length > 0) return ok(undefined);
        await remove(r, optionEntries(entries, ref.componentKey, fromKey));
        await logOption(r, day, found.value as Required<Found>);
        return ok(undefined);
      });
    },

    /**
     * − / + on a single-part option with an amount (CHK-2, CHK-15): steps the logged amount in the plan's
     * unit; the first + logs the default; reaching 0 removes the entry.
     */
    async stepOption(day: DiaryDay, ref: OptionRef, direction: 1 | -1): Promise<Result<void, DiaryProblem>> {
      return write(async (r) => {
        const found = await locate(r, day, ref.mealKey, ref);
        if (!found.ok) return found;
        const part = found.value.option?.parts[0];
        if (found.value.option?.parts.length !== 1 || part?.quantity.kind !== 'amount') return err('noStepper');
        const [entry] = optionEntries(await r.diary.listEntries(day), ref.componentKey, ref.optionKey);
        // A product chosen in its own unit is changed from its line, not by − / + (CHK-13).
        if (entry && chosenProduct(entry, part)) return err('noStepper');
        const next = step(loggedValue(entry), direction, part.quantity);
        if (next === null) {
          if (entry) await remove(r, [entry]);
        } else if (entry) {
          const at = toInstant(clock.now());
          const quantity: Quantity = {
            kind: 'amount',
            amount: { kind: 'exact', value: next },
            unit: part.quantity.unit,
          };
          await r.diary.putEntry({
            ...entry,
            actual: { quantity },
            ...(await nutrition(r, part, quantity)),
            updatedAt: at,
          });
        } else await logOption(r, day, found.value as Required<Found>, next);
        return ok(undefined);
      });
    },

    /**
     * Eats an item of one meal with another meal on the day (owner, DL-113), or back with its own. Only the day
     * changes: the plan stays as it is, and what is logged for the item stays logged.
     */
    async moveItem(
      day: DiaryDay,
      item: { readonly fromMealKey: string; readonly componentKey: string },
      toMealKey: string,
    ): Promise<Result<void, DiaryProblem>> {
      return write(async (r) => {
        const found = await locate(r, day, item.fromMealKey);
        if (!found.ok) return found;
        const meals = found.value.plan.template?.meals ?? [];
        if (!found.value.meal.components.some((c) => c.key === item.componentKey)) return err('notInPlan');
        if (!meals.some((m) => m.key === toMealKey)) return err('notInPlan');
        const record = await r.days.get(day);
        const before = record && !record.deletedAt ? record.moves : [];
        // Moves left from an earlier plan of the day are dropped when the day is arranged again.
        const valid = before.filter((m) => placementOf(meals, [m]).size > 0);
        const moves = withMove(valid, { ...item, toMealKey });
        if (moves.length > MAX_MOVES) return err('tooMany');
        const at = toInstant(clock.now());
        await r.days.put(
          record
            ? { id: record.id, userId: record.userId, createdAt: record.createdAt, updatedAt: at, diaryDay: day, moves }
            : { id: ids.next(), userId: await userId(r), createdAt: at, updatedAt: at, diaryDay: day, moves },
        );
        return ok(undefined);
      });
    },

    /** Marks a meal skipped, or unmarks it (CHK-6). Only a meal with nothing logged can be skipped. */
    async toggleSkip(day: DiaryDay, mealKey: string): Promise<Result<void, DiaryProblem>> {
      return write(async (r) => {
        const found = await locate(r, day, mealKey);
        if (!found.ok) return found;
        const statuses = (await r.diary.listMealStatuses(day)).filter((s) => s.mealKey === mealKey && !s.deletedAt);
        if (statuses.length > 0) {
          await clearSkip(r, day, mealKey);
          return ok(undefined);
        }
        const meals = found.value.plan.template?.meals ?? [];
        if ((await entriesOfMeal(r, day, meals, mealKey)).length > 0) return err('mealHasEntries');
        const at = toInstant(clock.now());
        const status: MealStatus = {
          id: ids.next(),
          userId: await userId(r),
          createdAt: at,
          updatedAt: at,
          diaryDay: day,
          planVersionId: found.value.plan.version.id,
          mealKey,
          status: 'skipped',
        };
        await r.diary.putMealStatus(status);
        return ok(undefined);
      });
    },

    /** "Eaten out" on a meal that allows it (CHK-14), or unticks it. Only a meal with nothing logged. */
    async toggleEatenOut(day: DiaryDay, mealKey: string): Promise<Result<void, DiaryProblem>> {
      return write(async (r) => {
        const found = await locate(r, day, mealKey);
        if (!found.ok) return found;
        const mine = await entriesOfMeal(r, day, found.value.plan.template?.meals ?? [], mealKey);
        const out = mine.filter((e) => e.kind === 'eatenOut');
        if (out.length > 0) {
          await remove(r, out);
          return ok(undefined);
        }
        if (mine.length > 0) return err('mealHasEntries');
        const { plan, meal } = found.value;
        const now = clock.now();
        const at = toInstant(now);
        await r.diary.putEntry({
          id: ids.next(),
          userId: await userId(r),
          createdAt: at,
          updatedAt: at,
          diaryDay: day,
          loggedAt: at,
          tzOffsetMin: clock.utcOffsetMinutes(now),
          kind: 'eatenOut',
          plan: { versionId: plan.version.id, templateKey: plan.template?.key ?? '', mealKey },
          foodName: meal.name,
          actual: { quantity: { kind: 'unquantified' } },
          nutrients: {},
        });
        await clearSkip(r, day, mealKey);
        await lockVersion(r, plan);
        return ok(undefined);
      });
    },

    /**
     * A food from the catalogue, at an amount, eaten instead of an item (a substitution, CHK-4), added to a meal
     * or eaten outside meals (CHK-5). Its nutrients are a snapshot (NFR-6); an amount that does not convert
     * leaves them unknown (NUT-4, NUT-6).
     */
    async addFood(
      day: DiaryDay,
      target: FoodTarget,
      foodId: Id,
      quantity: Quantity,
    ): Promise<Result<void, DiaryProblem>> {
      if (quantityProblems(quantity).length > 0) return err('badAmount');
      return write(async (r) => {
        if (day > (await today(r))) return err('future');
        const food = await r.foods.getFood(foodId);
        if (!food || food.deletedAt) return err('noFood');
        let plan: DiaryEntry['plan'];
        let found: Found | undefined;
        if (target.kind !== 'snack') {
          const located = await locate(r, day, target.mealKey);
          if (!located.ok) return located;
          found = located.value;
          const base = {
            versionId: found.plan.version.id,
            templateKey: found.plan.template?.key ?? '',
            mealKey: target.mealKey,
          };
          if (target.kind === 'instead') {
            if (!found.meal.components.some((c) => c.key === target.componentKey)) return err('notInPlan');
            plan = { ...base, componentKey: target.componentKey };
          } else plan = base;
        }
        const now = clock.now();
        const at = toInstant(now);
        await r.diary.putEntry({
          id: ids.next(),
          userId: await userId(r),
          createdAt: at,
          updatedAt: at,
          diaryDay: day,
          loggedAt: at,
          tzOffsetMin: clock.utcOffsetMinutes(now),
          kind: target.kind === 'instead' ? 'substitution' : 'unplanned',
          ...(plan ? { plan } : {}),
          foodName: foodName(food),
          actual: { quantity },
          ...(await nutrition(r, { foodId }, quantity)),
        });
        if (found) {
          await clearSkip(r, day, found.meal.key);
          await lockVersion(r, found.plan);
        }
        return ok(undefined);
      });
    },

    /** A new amount for a food added from the catalogue (CHK-10: edited later); nutrients follow. */
    async setAmount(day: DiaryDay, entryId: Id, quantity: Quantity): Promise<Result<void, DiaryProblem>> {
      if (quantityProblems(quantity).length > 0) return err('badAmount');
      return write(async (r) => {
        const entry = (await r.diary.listEntries(day)).find((e) => e.id === entryId && !e.deletedAt);
        if (!entry || (entry.kind !== 'unplanned' && entry.kind !== 'substitution')) return err('notFound');
        await r.diary.putEntry({
          ...entry,
          actual: { quantity },
          ...(await nutrition(r, entry, quantity)),
          updatedAt: toInstant(clock.now()),
        });
        return ok(undefined);
      });
    },

    /**
     * The product and amount eaten for a logged part of the plan (CHK-13, DL-95), e.g. for "a portion of fish" or
     * "up to 100 kcal": the entry takes the food's name and its nutrients for that amount, as a snapshot (NFR-6).
     * The next tap on the same option starts from it.
     */
    async setProduct(day: DiaryDay, entryId: Id, foodId: Id, quantity: Quantity): Promise<Result<void, DiaryProblem>> {
      if (quantity.kind !== 'amount' || quantityProblems(quantity).length > 0) return err('badAmount');
      return write(async (r) => {
        const entry = (await r.diary.listEntries(day)).find((e) => e.id === entryId && !e.deletedAt);
        if (!entry || entry.kind !== 'planned') return err('notFound');
        const food = await r.foods.getFood(foodId);
        if (!food || food.deletedAt) return err('noFood');
        await r.diary.putEntry({
          ...entry,
          foodName: foodName(food),
          actual: { quantity },
          ...(await nutrition(r, { foodId }, quantity)),
          updatedAt: toInstant(clock.now()),
        });
        return ok(undefined);
      });
    },

    /**
     * What a new alternative of an item is compared with (owner, DL-91, DL-92): the kind of the item (as set, or
     * inferred from its options) and an option whose values are known, or the item's "up to N kcal". `reference`
     * null: nothing known, so the amount is typed by hand. null: no such item.
     */
    async alternativeBasis(
      day: DiaryDay,
      mealKey: string,
      componentKey: string,
    ): Promise<{
      kind: ComponentCategory | undefined;
      reference: { option: PlanOption; values: PortionValues; capped: boolean } | null;
    } | null> {
      return uow.read(async (r) => {
        const plan = await planInForce(r, day);
        const meal = plan?.template?.meals.find((m) => m.key === mealKey);
        const component = meal?.components.find((c) => c.key === componentKey);
        if (!component) return null;
        const profiles = new Map<Id, NutritionProfile>();
        for (const id of new Set(component.options.flatMap((o) => o.parts.flatMap((p) => p.foodId ?? [])))) {
          const food = await r.foods.getFood(id);
          const profile = food && !food.deletedAt ? await r.foods.getProfile(food.currentProfileId) : undefined;
          if (profile) profiles.set(id, profile);
        }
        const ref = itemReference(component.options, profiles);
        const option = ref && component.options.find((o) => o.key === ref.optionKey);
        return {
          kind: itemKind(component, profiles),
          reference: ref && option ? { option, values: ref.values, capped: ref.capped } : null,
        };
      });
    },

    /** Removes one entry, e.g. one the current plan no longer shows (CHK-10). */
    async removeEntry(day: DiaryDay, entryId: Id): Promise<Result<void, DiaryProblem>> {
      return write(async (r) => {
        const entry = (await r.diary.listEntries(day)).find((e) => e.id === entryId && !e.deletedAt);
        if (entry) await remove(r, [entry]);
        return ok(undefined);
      });
    },
  };
}

export type DiaryUseCases = ReturnType<typeof diaryUseCases>;
