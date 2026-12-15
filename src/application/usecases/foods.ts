/**
 * Food catalogue use cases, first slice (NUT-7, NUT-10, owner DL-82): foods typed in from a product label,
 * edited as new profile versions, listed for linking to plan items. Writes announce 'food'.
 */
import {
  foodName,
  labelInputOf,
  labelNutrients,
  labelProblems,
  tokensOf,
  type Food,
  type LabelInput,
  type LabelProblem,
  type NutritionProfile,
} from '../../domain/food/food';
import type { Id } from '../../domain/shared/id';
import { toInstant } from '../../domain/shared/instant';
import { err, ok, type Result } from '../../domain/shared/result';
import type { ChangeBus } from '../changes';
import type { Clock, IdGenerator, Repositories, UnitOfWork } from '../ports';

export interface FoodDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly bus: ChangeBus;
}

/** A food with its current profile. */
export interface FoodView {
  readonly food: Food;
  readonly profile: NutritionProfile;
}

export type FoodProblem = readonly LabelProblem[] | 'notFound';

export function foodUseCases({ uow, clock, ids, bus }: FoodDeps) {
  async function userId(r: Repositories): Promise<Id> {
    const value = await r.meta.get('userId');
    if (!value) throw new Error('no local user yet: onboarding must come first');
    return value as Id;
  }

  async function current(r: Repositories, food: Food): Promise<FoodView | undefined> {
    const profile = await r.foods.getProfile(food.currentProfileId);
    return profile ? { food, profile } : undefined;
  }

  return {
    /** Every food that is not deleted, by name (NUT-8 search comes with the reference dataset). */
    async list(): Promise<FoodView[]> {
      return uow.read(async (r) => {
        const views: FoodView[] = [];
        for (const food of await r.foods.listFoods()) {
          if (food.deletedAt) continue;
          const view = await current(r, food);
          if (view) views.push(view);
        }
        return views.sort((a, b) => foodName(a.food).localeCompare(foodName(b.food), 'he'));
      });
    },

    /**
     * Saves a label: a new food, or, with `foodId`, a new version of that food's profile (NUT-10). Values are
     * per 100 g or 100 ml, as printed on labels; an empty value stays unknown (NUT-6).
     */
    async saveLabel(input: LabelInput, foodId?: Id): Promise<Result<FoodView, FoodProblem>> {
      const problems = labelProblems(input);
      if (problems.length > 0) return err(problems);
      const result = await uow.write(async (r): Promise<Result<FoodView, FoodProblem>> => {
        const now = toInstant(clock.now());
        const user = await userId(r);
        const existing = foodId ? await r.foods.getFood(foodId) : undefined;
        if (foodId && (!existing || existing.deletedAt)) return err('notFound');
        const previous = existing ? await r.foods.getProfile(existing.currentProfileId) : undefined;
        const profile: NutritionProfile = {
          id: ids.next(),
          userId: user,
          createdAt: now,
          updatedAt: now,
          foodId: existing?.id ?? ids.next(),
          version: (previous?.version ?? 0) + 1,
          basis: { quantity: 100, unit: input.basisUnit },
          state: 'asSold',
          ediblePortion: true,
          nutrients: labelNutrients(input),
          servings: input.servings.map((s) => ({ label: s.label.trim(), amount: s.amount })),
          capturedAt: now,
        };
        const name = input.name.trim();
        const food: Food = existing
          ? { ...existing, names: { ...existing.names, he: name }, searchTokens: tokensOf(name) }
          : {
              id: profile.foodId,
              userId: user,
              createdAt: now,
              updatedAt: now,
              names: { he: name },
              kind: 'custom',
              origin: { source: 'label' },
              currentProfileId: profile.id,
              searchTokens: tokensOf(name),
            };
        const saved: Food = { ...food, currentProfileId: profile.id, updatedAt: now };
        await r.foods.putProfile(profile);
        await r.foods.putFood(saved);
        return ok({ food: saved, profile });
      });
      if (result.ok) bus.publish(['food']);
      return result;
    },

    /** The form's values for a food, to edit them. */
    async label(foodId: Id): Promise<LabelInput | undefined> {
      return uow.read(async (r) => {
        const food = await r.foods.getFood(foodId);
        const view = food && !food.deletedAt ? await current(r, food) : undefined;
        return view ? labelInputOf(view.food, view.profile) : undefined;
      });
    },
  };
}

export type FoodUseCases = ReturnType<typeof foodUseCases>;
