/**
 * Water use cases (HYD-1…HYD-3): a glass in one tap, "−" for the last glass, any other amount, editing and
 * removing a drink of the day, and the day's total against an optional target. Writes announce 'water'.
 */
import { diaryDayOf, type DiaryDay } from '../../domain/shared/diaryDay';
import type { Id } from '../../domain/shared/id';
import { toInstant } from '../../domain/shared/instant';
import { err, ok, type Result } from '../../domain/shared/result';
import { DEFAULT_SETTINGS } from '../../domain/profile/profile';
import { activeDrinks, drinkToRemove, totalMl, validDrinkMl, type WaterEntry } from '../../domain/water/water';
import type { ChangeBus } from '../changes';
import type { Clock, IdGenerator, Repositories, UnitOfWork } from '../ports';

export interface WaterDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly bus: ChangeBus;
}

export interface WaterDay {
  readonly day: DiaryDay;
  readonly drinks: readonly WaterEntry[];
  readonly totalMl: number;
  readonly glassMl: number;
  readonly targetMl: number | null;
  /** Coffee drunk that day, in ml, counted in `totalMl` only when the setting says so (COF-4) */
  readonly coffeeMl: number;
}

export function waterUseCases({ uow, clock, ids, bus }: WaterDeps) {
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

  async function glassMl(r: Repositories): Promise<number> {
    return (await r.settings.get())?.waterGlassMl ?? DEFAULT_SETTINGS.waterGlassMl;
  }

  async function addTo(r: Repositories, day: DiaryDay | undefined, ml: number) {
    const now = toInstant(clock.now());
    const entry: WaterEntry = {
      id: ids.next(),
      userId: await userId(r),
      createdAt: now,
      updatedAt: now,
      diaryDay: day ?? (await today(r)),
      at: now,
      ml,
    };
    await r.water.put(entry);
  }

  const changed = () => bus.publish(['water']);

  return {
    /** The day's drinks and total; the current diary day when `day` is not given. */
    async day(day?: DiaryDay): Promise<WaterDay> {
      return uow.read(async (r) => {
        const d = day ?? (await today(r));
        const entries = await r.water.listDay(d);
        const settings = await r.settings.get();
        const coffee = settings?.coffeeCountsAsWater
          ? (await r.coffee.listDay(d)).filter((c) => !c.deletedAt).reduce((a, c) => a + c.sizeMl, 0)
          : 0;
        return {
          day: d,
          drinks: activeDrinks(entries),
          totalMl: totalMl(entries) + coffee,
          coffeeMl: coffee,
          glassMl: settings?.waterGlassMl ?? DEFAULT_SETTINGS.waterGlassMl,
          targetMl: settings?.waterTargetMl ?? null,
        };
      });
    },

    /** HYD-1: one glass of the size in settings. */
    async addGlass(day?: DiaryDay): Promise<void> {
      await uow.write(async (r) => addTo(r, day, await glassMl(r)));
      changed();
    },

    /** HYD-2: any other amount, e.g. a bottle. */
    async add(ml: number, day?: DiaryDay): Promise<Result<void, 'invalid'>> {
      if (!validDrinkMl(ml)) return err('invalid');
      await uow.write((r) => addTo(r, day, ml));
      changed();
      return ok(undefined);
    },

    /** HYD-2: "−" removes the last glass of the usual size (the screen asks first). false: nothing to remove. */
    async removeGlass(day?: DiaryDay): Promise<boolean> {
      const removed = await uow.write(async (r) => {
        const d = day ?? (await today(r));
        const target = drinkToRemove(await r.water.listDay(d), await glassMl(r));
        if (!target) return false;
        const now = toInstant(clock.now());
        await r.water.put({ ...target, deletedAt: now, updatedAt: now });
        return true;
      });
      if (removed) changed();
      return removed;
    },

    /** HYD-2: change the amount of one drink. */
    async update(id: Id, ml: number): Promise<Result<void, 'invalid' | 'notFound'>> {
      if (!validDrinkMl(ml)) return err('invalid');
      const result = await uow.write(async (r): Promise<Result<void, 'notFound'>> => {
        const entry = await r.water.get(id);
        if (!entry || entry.deletedAt) return err('notFound');
        await r.water.put({ ...entry, ml, updatedAt: toInstant(clock.now()) });
        return ok(undefined);
      });
      if (result.ok) changed();
      return result;
    },

    /** HYD-2: remove one drink from the day's list. */
    async remove(id: Id): Promise<Result<void, 'notFound'>> {
      const result = await uow.write(async (r): Promise<Result<void, 'notFound'>> => {
        const entry = await r.water.get(id);
        if (!entry || entry.deletedAt) return err('notFound');
        const now = toInstant(clock.now());
        await r.water.put({ ...entry, deletedAt: now, updatedAt: now });
        return ok(undefined);
      });
      if (result.ok) changed();
      return result;
    },
  };
}

export type WaterUseCases = ReturnType<typeof waterUseCases>;
