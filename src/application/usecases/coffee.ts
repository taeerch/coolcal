/**
 * Coffee (COF-1, COF-2, COF-4, DL-111): the user's coffee types, cups logged with one tap, and their additions as
 * one linked diary entry outside meals (US-9). Deleting a cup deletes its entry in the same transaction.
 * Writes announce 'coffee', 'diary' (the day's totals) and 'water' (coffee may count as drinking).
 */
import {
  additionsNutrients,
  coffeeTypesProblem,
  defaultCoffeeTypes,
  type CoffeeEntry,
  type CoffeeType,
  type CoffeeTypeProblem,
} from '../../domain/coffee/coffee';
import { foodName, nutrientsOf } from '../../domain/food/food';
import type { NutrientValues } from '../../domain/nutrition/nutrients';
import { diaryDayOf, type DiaryDay } from '../../domain/shared/diaryDay';
import type { Id } from '../../domain/shared/id';
import { toInstant } from '../../domain/shared/instant';
import { err, ok, type Result } from '../../domain/shared/result';
import type { Quantity } from '../../domain/units/quantity';
import type { ChangeBus } from '../changes';
import type { Clock, IdGenerator, Repositories, UnitOfWork } from '../ports';

export interface CoffeeDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly bus: ChangeBus;
}

/** An addition with the food's name and its nutrients for that amount (null: unknown) */
export interface AdditionView {
  readonly foodId: Id;
  readonly name: string;
  readonly quantity: Quantity;
  readonly nutrients: NutrientValues | null;
}

export interface CoffeeTypeView {
  readonly type: CoffeeType;
  readonly additions: readonly AdditionView[];
  /** The additions' calories for one cup; null when one of them is unknown */
  readonly kcal: number | null;
}

export interface CoffeeDay {
  readonly day: DiaryDay;
  readonly cups: readonly CoffeeEntry[];
  /** Calories of each cup's additions, by cup id (from its diary entry) */
  readonly kcal: Readonly<Record<string, number | null>>;
  readonly types: readonly CoffeeTypeView[];
  readonly countsAsWater: boolean;
}

export function coffeeUseCases({ uow, clock, ids, bus }: CoffeeDeps) {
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

  async function typesOf(r: Repositories): Promise<readonly CoffeeType[]> {
    const settings = await r.settings.get();
    return settings?.coffeeTypes ?? defaultCoffeeTypes((await r.profile.get())?.locale ?? 'he');
  }

  async function addition(r: Repositories, foodId: Id, quantity: Quantity): Promise<AdditionView> {
    const food = await r.foods.getFood(foodId);
    const profile = food && !food.deletedAt ? await r.foods.getProfile(food.currentProfileId) : undefined;
    const values = profile ? nutrientsOf(profile, quantity) : null;
    return {
      foodId,
      name: food ? foodName(food) : '',
      quantity,
      nutrients: values?.ok ? values.value : null,
    };
  }

  async function view(r: Repositories, type: CoffeeType): Promise<CoffeeTypeView> {
    const additions: AdditionView[] = [];
    for (const a of type.additions) additions.push(await addition(r, a.foodId, a.quantity));
    const nutrients = additionsNutrients(additions, (a) => a.nutrients);
    const kcal = nutrients['energyKcal'];
    return { type, additions, kcal: additions.length === 0 ? 0 : typeof kcal === 'number' ? kcal : null };
  }

  const changed = () => bus.publish(['coffee', 'diary', 'water']);

  return {
    /** The day's cups, the types to tap, and whether coffee counts as drinking (COF-4). */
    async day(day?: DiaryDay): Promise<CoffeeDay> {
      return uow.read(async (r) => {
        const d = day ?? (await today(r));
        const cups = (await r.coffee.listDay(d)).filter((c) => !c.deletedAt).sort((a, b) => a.at.localeCompare(b.at));
        const kcal: Record<string, number | null> = {};
        const entries = await r.diary.listEntries(d);
        for (const c of cups) {
          const e = entries.find((x) => x.id === c.diaryEntryId);
          const v = e?.nutrients['energyKcal'];
          kcal[c.id] = c.additions.length === 0 ? 0 : typeof v === 'number' ? v : null;
        }
        const types: CoffeeTypeView[] = [];
        for (const t of await typesOf(r)) types.push(await view(r, t));
        return { day: d, cups, kcal, types, countsAsWater: (await r.settings.get())?.coffeeCountsAsWater ?? false };
      });
    },

    /** COF-1: one cup of a type; COF-2: its additions become one diary entry outside meals. */
    async add(typeId: string, day?: DiaryDay): Promise<Result<void, 'future' | 'noType'>> {
      const result = await uow.write(async (r): Promise<Result<void, 'future' | 'noType'>> => {
        const d = day ?? (await today(r));
        if (d > (await today(r))) return err('future');
        const type = (await typesOf(r)).find((t) => t.id === typeId);
        if (!type) return err('noType');
        const user = await userId(r);
        const now = clock.now();
        const at = toInstant(now);
        const cupId = ids.next();
        let diaryEntryId: Id | undefined;
        if (type.additions.length > 0) {
          const v = await view(r, type);
          diaryEntryId = ids.next();
          await r.diary.putEntry({
            id: diaryEntryId,
            userId: user,
            createdAt: at,
            updatedAt: at,
            diaryDay: d,
            loggedAt: at,
            tzOffsetMin: clock.utcOffsetMinutes(now),
            kind: 'unplanned',
            foodName: type.name,
            actual: {
              quantity: { kind: 'amount', amount: { kind: 'exact', value: type.sizeMl }, unit: { kind: 'ml' } },
            },
            nutrients: additionsNutrients(v.additions, (a) => a.nutrients),
            note: v.additions.map((a) => a.name).join(', '),
            linkedCoffeeId: cupId,
          });
        }
        await r.coffee.put({
          id: cupId,
          userId: user,
          createdAt: at,
          updatedAt: at,
          diaryDay: d,
          at,
          typeId: type.id,
          name: type.name,
          sizeMl: type.sizeMl,
          additions: type.additions,
          ...(diaryEntryId && { diaryEntryId }),
        });
        return ok(undefined);
      });
      if (result.ok) changed();
      return result;
    },

    /** Removes a cup and, in the same transaction, its diary entry (US-9). */
    async remove(id: Id): Promise<boolean> {
      const done = await uow.write(async (r) => {
        const cup = await r.coffee.get(id);
        if (!cup || cup.deletedAt) return false;
        const at = toInstant(clock.now());
        await r.coffee.put({ ...cup, updatedAt: at, deletedAt: at });
        if (cup.diaryEntryId) {
          const entry = (await r.diary.listEntries(cup.diaryDay)).find((e) => e.id === cup.diaryEntryId);
          if (entry && !entry.deletedAt) await r.diary.putEntry({ ...entry, updatedAt: at, deletedAt: at });
        }
        return true;
      });
      if (done) changed();
      return done;
    },

    /** The types as the user set them (COF-1). Cups already logged keep what they were (NFR-6). */
    async saveTypes(types: readonly CoffeeType[]): Promise<Result<void, CoffeeTypeProblem | 'noProfile'>> {
      const problem = coffeeTypesProblem(types);
      if (problem) return err(problem);
      const result = await uow.write(async (r): Promise<Result<void, 'noProfile'>> => {
        const settings = await r.settings.get();
        if (!settings) return err('noProfile');
        const clean = types.map((t) => ({ ...t, name: t.name.trim() }));
        await r.settings.put({ ...settings, coffeeTypes: clean, updatedAt: toInstant(clock.now()) });
        return ok(undefined);
      });
      if (result.ok) bus.publish(['coffee', 'settings']);
      return result;
    },

    /** COF-4: whether a cup's size counts toward the day's drinking. Off by default (Q-14). */
    async setCountsAsWater(on: boolean): Promise<void> {
      await uow.write(async (r) => {
        const settings = await r.settings.get();
        if (settings) await r.settings.put({ ...settings, coffeeCountsAsWater: on, updatedAt: toInstant(clock.now()) });
      });
      bus.publish(['coffee', 'settings', 'water']);
    },

    /** The food's name and an amount's nutrients, for the type editor */
    async addition(foodId: Id, quantity: Quantity): Promise<AdditionView> {
      return uow.read((r) => addition(r, foodId, quantity));
    },
  };
}

export type CoffeeUseCases = ReturnType<typeof coffeeUseCases>;
