/**
 * Food catalogue use cases (NUT-7, NUT-8, NUT-10, owner DL-82): foods typed in from a product label, edited as
 * new profile versions; search over the user's foods and the bundled reference foods, which are copied into the
 * user's data when first used (DL-28). Writes announce 'food'.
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
import {
  buildIndex,
  referencePenalty,
  searchMore,
  type ReferenceFood,
  type ReferenceSet,
  type SearchIndex,
} from '../../domain/food/reference';
import type { Id } from '../../domain/shared/id';
import { toInstant } from '../../domain/shared/instant';
import { err, ok, type Result } from '../../domain/shared/result';
import type { ChangeBus } from '../changes';
import type { Clock, IdGenerator, ReferenceCatalog, Repositories, UnitOfWork } from '../ports';

export interface FoodDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly bus: ChangeBus;
  readonly catalog: ReferenceCatalog;
}

/** A food with its current profile. */
export interface FoodView {
  readonly food: Food;
  readonly profile: NutritionProfile;
}

export type FoodProblem = readonly LabelProblem[] | 'notFound';

export interface FoodSearch {
  /** The user's own foods (typed in, or reference foods already used) */
  readonly mine: readonly FoodView[];
  /** Reference foods not used yet */
  readonly reference: readonly ReferenceFood[];
  /** null when the reference file could not be loaded: the user's own foods still work */
  readonly attribution: ReferenceSet['attribution'] | null;
  /** More foods matched than were listed: more letters narrow them (DL-100) */
  readonly more: boolean;
}

export function foodUseCases({ uow, clock, ids, bus, catalog }: FoodDeps) {
  let referenceIndex: { set: ReferenceSet; index: SearchIndex<ReferenceFood> } | undefined;
  async function reference(): Promise<{ set: ReferenceSet; index: SearchIndex<ReferenceFood> } | undefined> {
    try {
      const set = await catalog.load();
      if (referenceIndex?.set !== set) {
        const index = buildIndex(set.foods, (f) => ({ name: f.he, other: f.en, penalty: referencePenalty(f) }));
        referenceIndex = { set, index };
      }
      return referenceIndex;
    } catch {
      return undefined;
    }
  }

  async function userId(r: Repositories): Promise<Id> {
    const value = await r.meta.get('userId');
    if (!value) throw new Error('no local user yet: onboarding must come first');
    return value as Id;
  }

  async function current(r: Repositories, food: Food): Promise<FoodView | undefined> {
    const profile = await r.foods.getProfile(food.currentProfileId);
    return profile ? { food, profile } : undefined;
  }

  async function list(): Promise<FoodView[]> {
    return uow.read(async (r) => {
      const views: FoodView[] = [];
      for (const food of await r.foods.listFoods()) {
        if (food.deletedAt) continue;
        const view = await current(r, food);
        if (view) views.push(view);
      }
      return views.sort((a, b) => foodName(a.food).localeCompare(foodName(b.food), 'he'));
    });
  }

  return {
    /** Every food that is not deleted, by name. */
    list,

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

    /**
     * Foods matching what the user typed (NUT-8): their own first, then the reference foods, each in alphabetical
     * order (owner, DL-100). A reference food already copied shows once, as the user's own.
     */
    async search(query: string, limit = 12): Promise<FoodSearch> {
      const views = await list();
      const mine = searchMore(
        buildIndex(views, (v) => ({ name: foodName(v.food), other: v.food.names.en ?? '' })),
        query,
        limit,
      );
      const ref = await reference();
      if (!ref) return { mine: mine.items, reference: [], attribution: null, more: mine.more };
      const used = new Set(views.filter((v) => v.food.origin.source === 'tzameret').map((v) => v.food.origin.sourceId));
      const found = searchMore(ref.index, query, limit + used.size);
      const fresh = found.items.filter((f) => !used.has(f.code));
      return {
        mine: mine.items,
        reference: fresh.slice(0, limit),
        attribution: ref.set.attribution,
        more: mine.more || found.more || fresh.length > limit,
      };
    },

    /** The user's copy of a reference food, made on first use (DL-28): later dataset editions never change it. */
    async useReference(code: string): Promise<Result<FoodView, 'notFound'>> {
      const ref = await reference();
      const source = ref?.set.foods.find((f) => f.code === code);
      if (!ref || !source) return err('notFound');
      const result = await uow.write(async (r): Promise<FoodView> => {
        for (const food of await r.foods.listFoods()) {
          if (food.deletedAt || food.origin.source !== 'tzameret' || food.origin.sourceId !== code) continue;
          const view = await current(r, food);
          if (view) return view;
        }
        const now = toInstant(clock.now());
        const user = await userId(r);
        const foodId = ids.next();
        const profile: NutritionProfile = {
          id: ids.next(),
          userId: user,
          createdAt: now,
          updatedAt: now,
          foodId,
          version: 1,
          basis: { quantity: 100, unit: 'g' },
          state: source.state,
          ediblePortion: true,
          nutrients: source.nutrients,
          servings: source.servings,
          capturedAt: now,
        };
        const food: Food = {
          id: foodId,
          userId: user,
          createdAt: now,
          updatedAt: now,
          names: source.en ? { he: source.he, en: source.en } : { he: source.he },
          kind: 'generic',
          origin: { source: 'tzameret', sourceId: code, datasetVersion: ref.set.datasetVersion },
          currentProfileId: profile.id,
          searchTokens: tokensOf(`${source.he} ${source.en}`).slice(0, 100),
        };
        await r.foods.putProfile(profile);
        await r.foods.putFood(food);
        return { food, profile };
      });
      bus.publish(['food']);
      return ok(result);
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
