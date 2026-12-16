/**
 * Plan use cases (PLN-1…PLN-6, IMP-6): drafts from import or by hand, activation, the plan in force today.
 * Each write is one transaction and announces 'plan' after it commits.
 */
import {
  activeVersionIdOn,
  badTargets,
  duplicateVersion,
  finalizeProblems,
  sameMenu,
  templateFor,
  type ComponentCategory,
  type DayTemplate,
  type Plan,
  type PlanProblem,
  type PlanOption,
  type PlanSource,
  type PlanVersion,
  type TargetSet,
} from '../../domain/plan/plan';
import { foodName, nutrientsOf } from '../../domain/food/food';
import { addAlternative } from '../../domain/plan/edit';
import { applyMatches, rememberedMatches } from '../../domain/plan/matches';
import { addDays, diaryDayOf, type DiaryDay } from '../../domain/shared/diaryDay';
import type { Id } from '../../domain/shared/id';
import { toInstant } from '../../domain/shared/instant';
import { err, ok, type Result } from '../../domain/shared/result';
import { quantityProblems, type Quantity } from '../../domain/units/quantity';
import type { ChangeBus } from '../changes';
import type { Clock, IdGenerator, Repositories, UnitOfWork } from '../ports';

export interface PlanDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly bus: ChangeBus;
}

export interface DraftInput {
  readonly name: string;
  /** Page images to show next to the draft during review (IMP-5) */
  readonly pageImages?: readonly Uint8Array<ArrayBuffer>[];
  readonly source: PlanSource;
  readonly instructions: readonly string[];
  readonly dayTemplates: readonly DayTemplate[];
  readonly targets?: TargetSet;
}

/** Why an alternative was not added: e.g. the day shown is under an older plan than today's. */
export type AlternativeProblem = 'badAmount' | 'future' | 'noPlan' | 'notCurrent' | 'noFood' | 'notInPlan';

export interface PlanForDay {
  readonly day: DiaryDay;
  readonly plan: Plan;
  readonly version: PlanVersion;
  /** undefined if the active version has no template for this weekday */
  readonly template?: DayTemplate;
}

/**
 * The plan in force on a day, with that weekday's template (PLN-4, PLN-10), inside a transaction.
 * A deleted plan is never in force: the activation before it applies again (DL-73).
 */
export async function planInForce(r: Repositories, day: DiaryDay): Promise<PlanForDay | null> {
  let activations = await r.plans.listActivations();
  for (;;) {
    const versionId = activeVersionIdOn(activations, day);
    if (!versionId) return null;
    const version = await r.plans.getVersion(versionId);
    const plan = version && (await r.plans.getPlan(version.planId));
    if (version && plan && !version.deletedAt && !plan.deletedAt) {
      const template = templateFor(version, day);
      return { day, plan, version, ...(template && { template }) };
    }
    activations = activations.filter((a) => a.planVersionId !== versionId);
  }
}

export function planUseCases({ uow, clock, ids, bus }: PlanDeps) {
  const now = () => toInstant(clock.now());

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

  /** The foods linked before to the same words, in every plan kept, linked to the parts that have none (IMP-7). */
  async function withRememberedFoods(r: Repositories, templates: readonly DayTemplate[]): Promise<DayTemplate[]> {
    const versions: PlanVersion[] = [];
    for (const plan of await r.plans.listPlans()) versions.push(...(await r.plans.listVersions(plan.id)));
    const live = new Map<string, Id>();
    for (const [key, foodId] of rememberedMatches(versions)) {
      const food = await r.foods.getFood(foodId);
      if (food && !food.deletedAt) live.set(key, foodId);
    }
    // Only links: a new PDF gives exactly its own menu, with nothing added from the plan before (owner, DL-99).
    return applyMatches(templates, live).templates;
  }

  /**
   * Entries logged under this plan with no values at all get them from a food linked since to their part (owner,
   * DL-101): logged before the link, they were left unknown (NUT-6). An entry that has any value, or a product of its
   * own, is never changed: values worked out before stay as they were (NFR-6). How many were filled.
   */
  async function fillMissing(r: Repositories, version: PlanVersion): Promise<number> {
    const mine = new Set((await r.plans.listVersions(version.planId)).map((v) => v.id));
    const starts = (await r.plans.listActivations())
      .filter((a) => a.planVersionId !== null && mine.has(a.planVersionId))
      .map((a) => a.effectiveFrom)
      .sort();
    const last = await today(r);
    let filled = 0;
    let day = starts[0] ?? last;
    for (let n = 0; day <= last && n < 400; n++, day = addDays(day, 1)) {
      for (const e of await r.diary.listEntries(day)) {
        const ref = e.plan;
        if (e.deletedAt || e.kind !== 'planned' || e.foodId || !ref || !('optionKey' in ref)) continue;
        if (!mine.has(ref.versionId) || Object.values(e.nutrients).some((v) => typeof v === 'number')) continue;
        const part = version.dayTemplates
          .find((t) => t.key === ref.templateKey)
          ?.meals.find((m) => m.key === ref.mealKey)
          ?.components.find((c) => c.key === ref.componentKey)
          ?.options.find((o) => o.key === ref.optionKey)?.parts[ref.partIndex];
        const food = part?.foodId ? await r.foods.getFood(part.foodId) : undefined;
        const profile = food && !food.deletedAt ? await r.foods.getProfile(food.currentProfileId) : undefined;
        const values = profile && nutrientsOf(profile, e.actual.quantity);
        if (!food || !profile || !values?.ok) continue;
        await r.diary.putEntry({
          ...e,
          foodId: food.id,
          profileId: profile.id,
          nutrients: values.value,
          updatedAt: now(),
        });
        filled++;
      }
    }
    return filled;
  }

  return {
    /** A fresh key for a template, meal, component or option added in the editor (DL-31). */
    newKey: (): string => ids.next(),

    /** Saves a new plan with a first draft version, e.g. the result of a PDF import (IMP-3). */
    async createDraft(input: DraftInput): Promise<Id> {
      const versionId = await uow.write(async (r) => {
        const user = await userId(r);
        const at = now();
        const plan: Plan = { id: ids.next(), userId: user, createdAt: at, updatedAt: at, name: input.name.trim() };
        // An import links the foods the user linked before to the same words (IMP-7, DL-97).
        const dayTemplates =
          input.source.kind === 'import' ? await withRememberedFoods(r, input.dayTemplates) : [...input.dayTemplates];
        const version: PlanVersion = {
          id: ids.next(),
          userId: user,
          createdAt: at,
          updatedAt: at,
          planId: plan.id,
          number: 1,
          status: 'draft',
          source: input.source,
          instructions: [...input.instructions],
          targets: input.targets ?? {},
          dayTemplates,
        };
        await r.plans.putPlan(plan);
        await r.plans.putVersion(version);
        for (const [i, bytes] of (input.pageImages ?? []).entries()) {
          await r.files.add({
            id: ids.next(),
            userId: user,
            createdAt: at,
            updatedAt: at,
            kind: 'pageImage',
            mime: 'image/jpeg',
            bytes,
            planVersionId: version.id,
            page: i + 1,
          });
        }
        return version.id;
      });
      bus.publish(['plan']);
      return versionId;
    },

    /** A version with its plan. `inForce`: the plan already has a final version, so a draft of it is an edit (PLN-15). */
    async getVersion(id: Id): Promise<{ plan: Plan; version: PlanVersion; inForce: boolean } | undefined> {
      return uow.read(async (r) => {
        const version = await r.plans.getVersion(id);
        const plan = version && (await r.plans.getPlan(version.planId));
        if (!version || !plan || version.deletedAt || plan.deletedAt) return undefined;
        const versions = await r.plans.listVersions(plan.id);
        return { plan, version, inForce: versions.some((v) => v.status === 'final' && !v.deletedAt) };
      });
    },

    /** Saves edits to a draft (PLN-2). A final version never changes (PLN-3). */
    async saveDraft(
      edited: Pick<PlanVersion, 'id' | 'instructions' | 'targets' | 'dayTemplates'>,
      planName?: string,
    ): Promise<Result<void, 'notFound' | 'notDraft'>> {
      const result = await uow.write(async (r) => {
        const current = await r.plans.getVersion(edited.id);
        if (!current || current.deletedAt) return err('notFound' as const);
        if (current.status !== 'draft') return err('notDraft' as const);
        const at = now();
        await r.plans.putVersion({
          ...current,
          instructions: [...edited.instructions],
          targets: edited.targets,
          dayTemplates: [...edited.dayTemplates],
          updatedAt: at,
        });
        if (planName !== undefined) {
          const plan = await r.plans.getPlan(current.planId);
          if (plan) await r.plans.putPlan({ ...plan, name: planName.trim(), updatedAt: at });
        }
        return ok(undefined);
      });
      if (result.ok) bus.publish(['plan']);
      return result;
    },

    /**
     * Makes a draft final and puts it in force from `effectiveFrom` (default today, PLN-3, PLN-4).
     * Refused while anything is missing or invalid (IMP-6). Other plans are archived, not deleted (PLN-6).
     */
    async activate(
      versionId: Id,
      effectiveFrom?: DiaryDay,
    ): Promise<Result<void, 'notFound' | 'notDraft' | readonly PlanProblem[]>> {
      let filled = 0;
      const result = await uow.write(async (r) => {
        const version = await r.plans.getVersion(versionId);
        if (!version || version.deletedAt) return err('notFound' as const);
        if (version.status !== 'draft') return err('notDraft' as const);
        const problems = finalizeProblems(version);
        if (problems.length > 0) return err(problems);
        const at = now();
        const from = effectiveFrom ?? (await today(r));
        // A new plan (e.g. a new PDF) without targets keeps the targets in force: they come from the
        // dietitian apart from the PDF (DL-8, DL-93).
        const before = Object.keys(version.targets).length === 0 ? await planInForce(r, from) : null;
        const targets = before?.version.targets ?? version.targets;
        await r.plans.putVersion({ ...version, targets, status: 'final', updatedAt: at });
        await r.plans.addActivation({
          id: ids.next(),
          userId: version.userId,
          createdAt: at,
          updatedAt: at,
          planVersionId: version.id,
          effectiveFrom: from,
        });
        for (const plan of await r.plans.listPlans()) {
          if (plan.id !== version.planId && !plan.archivedAt)
            await r.plans.putPlan({ ...plan, archivedAt: at, updatedAt: at });
        }
        filled = await fillMissing(r, version);
        const plan = await r.plans.getPlan(version.planId);
        if (plan?.archivedAt) {
          const unarchived: { -readonly [K in keyof Plan]: Plan[K] } = { ...plan, updatedAt: at };
          delete unarchived.archivedAt;
          await r.plans.putPlan(unarchived);
        }
        return ok(undefined);
      });
      if (result.ok) bus.publish(filled > 0 ? ['plan', 'diary'] : ['plan']);
      return result;
    },

    /**
     * A new draft that copies a version, to change a plan that is already in force (PLN-15).
     * If a draft of the same plan exists, that one is returned instead of making a second.
     */
    async editCopy(versionId: Id): Promise<Id | undefined> {
      const id = await uow.write(async (r) => {
        const version = await r.plans.getVersion(versionId);
        if (!version || version.deletedAt) return undefined;
        const versions = await r.plans.listVersions(version.planId);
        const open = versions.find((v) => v.status === 'draft' && !v.deletedAt);
        if (open) return open.id;
        const at = now();
        const number = Math.max(...versions.map((v) => v.number)) + 1;
        const copy = duplicateVersion(version, { id: ids.next(), createdAt: at, updatedAt: at }, number);
        await r.plans.putVersion(copy);
        return copy.id;
      });
      if (id) bus.publish(['plan']);
      return id;
    },

    /**
     * Adds a food as a new option of a plan item, kept in the menu (owner, DL-91): a new final version that copies
     * the one in force, in force from `day` (keys stay, so what is logged keeps its place, DL-31). The same item on
     * the other day types gets it too, and so does an open draft of the plan, so activating it later keeps it.
     * Only for a day whose plan is still the one in force today.
     */
    async addAlternative(input: {
      readonly day: DiaryDay;
      readonly mealKey: string;
      readonly componentKey: string;
      readonly foodId: Id;
      readonly quantity: Quantity;
      /** The name in the menu; default the food's name */
      readonly foodText?: string;
      /** The kind of part the item is (carb, protein …), kept on the item (DL-92) */
      readonly category?: ComponentCategory;
    }): Promise<Result<{ optionKey: string }, AlternativeProblem>> {
      if (quantityProblems(input.quantity).length > 0) return err('badAmount');
      const result = await uow.write(async (r): Promise<Result<{ optionKey: string }, AlternativeProblem>> => {
        const current = await today(r);
        if (input.day > current) return err('future');
        const inForce = await planInForce(r, input.day);
        if (!inForce?.template) return err('noPlan');
        if ((await planInForce(r, current))?.version.id !== inForce.version.id) return err('notCurrent');
        const food = await r.foods.getFood(input.foodId);
        if (!food || food.deletedAt) return err('noFood');
        const option: PlanOption = {
          key: ids.next(),
          parts: [{ foodText: input.foodText?.trim() || foodName(food), foodId: food.id, quantity: input.quantity }],
          constraints: [],
          addedOn: input.day,
        };
        const where = { templateKey: inForce.template.key, mealKey: input.mealKey, componentKey: input.componentKey };
        const templates = addAlternative(inForce.version.dayTemplates, where, option, input.category);
        if (!templates) return err('notInPlan');
        const at = now();
        const versions = await r.plans.listVersions(inForce.version.planId);
        const number = Math.max(...versions.map((v) => v.number)) + 1;
        const copy = duplicateVersion(inForce.version, { id: ids.next(), createdAt: at, updatedAt: at }, number);
        await r.plans.putVersion({ ...copy, status: 'final', dayTemplates: templates });
        await r.plans.addActivation({
          id: ids.next(),
          userId: copy.userId,
          createdAt: at,
          updatedAt: at,
          planVersionId: copy.id,
          effectiveFrom: input.day,
        });
        for (const draft of versions.filter((v) => v.status === 'draft' && !v.deletedAt)) {
          const edited = addAlternative(draft.dayTemplates, where, option, input.category);
          if (edited) await r.plans.putVersion({ ...draft, dayTemplates: edited, updatedAt: at });
        }
        return ok({ optionKey: option.key });
      });
      if (result.ok) bus.publish(['plan']);
      return result;
    },

    /**
     * New daily targets (PLN-8, DL-32, DL-93): a new final version that copies the one in force today with these
     * targets, in force from today; earlier days keep the targets they had. An open draft of the plan gets them too.
     */
    async setTargets(targets: TargetSet): Promise<Result<void, 'noPlan' | 'badTarget'>> {
      if (badTargets(targets).length > 0) return err('badTarget');
      const result = await uow.write(async (r): Promise<Result<void, 'noPlan' | 'badTarget'>> => {
        const day = await today(r);
        const inForce = await planInForce(r, day);
        if (!inForce) return err('noPlan');
        const at = now();
        const versions = await r.plans.listVersions(inForce.version.planId);
        const number = Math.max(...versions.map((v) => v.number)) + 1;
        const copy = duplicateVersion(inForce.version, { id: ids.next(), createdAt: at, updatedAt: at }, number);
        await r.plans.putVersion({ ...copy, status: 'final', targets });
        await r.plans.addActivation({
          id: ids.next(),
          userId: copy.userId,
          createdAt: at,
          updatedAt: at,
          planVersionId: copy.id,
          effectiveFrom: day,
        });
        for (const draft of versions.filter((v) => v.status === 'draft' && !v.deletedAt))
          await r.plans.putVersion({ ...draft, targets, updatedAt: at });
        return ok(undefined);
      });
      if (result.ok) bus.publish(['plan']);
      return result;
    },

    /** Throws away a draft that was never activated. */
    async discardDraft(versionId: Id): Promise<void> {
      await uow.write(async (r) => {
        const version = await r.plans.getVersion(versionId);
        if (!version || version.status !== 'draft') return;
        const at = now();
        await r.plans.putVersion({ ...version, deletedAt: at, updatedAt: at });
        await r.files.deleteByVersion(versionId);
        const others = (await r.plans.listVersions(version.planId)).filter((v) => v.id !== versionId && !v.deletedAt);
        const plan = await r.plans.getPlan(version.planId);
        if (plan && others.length === 0) await r.plans.putPlan({ ...plan, deletedAt: at, updatedAt: at });
      });
      bus.publish(['plan']);
    },

    /**
     * Deletes a plan with all its versions and page images (owner, DL-73). If it was in force, the plan that was
     * in force before it applies again; if there was none, no plan is in force.
     */
    async deletePlan(planId: Id): Promise<void> {
      await uow.write(async (r) => {
        const plan = await r.plans.getPlan(planId);
        if (!plan || plan.deletedAt) return;
        const at = now();
        for (const version of await r.plans.listVersions(planId)) {
          if (!version.deletedAt) await r.plans.putVersion({ ...version, deletedAt: at, updatedAt: at });
          await r.files.deleteByVersion(version.id);
        }
        await r.plans.putPlan({ ...plan, deletedAt: at, updatedAt: at });
      });
      bus.publish(['plan']);
    },

    /** The plan in force on a day (default today), with that weekday's template (PLN-4, PLN-10). */
    /**
     * The open edit copy of the plan in force today, when it says something else: changes that are not in force
     * yet, so Today neither shows nor counts them (DL-103).
     */
    async pendingEdit(): Promise<{ readonly versionId: Id; readonly planId: Id } | null> {
      return uow.read(async (r) => {
        const inForce = await planInForce(r, await today(r));
        if (!inForce) return null;
        const draft = (await r.plans.listVersions(inForce.plan.id)).find((v) => v.status === 'draft' && !v.deletedAt);
        if (!draft || sameMenu(draft, inForce.version)) return null;
        return { versionId: draft.id, planId: inForce.plan.id };
      });
    },

    async forDay(day?: DiaryDay): Promise<PlanForDay | null> {
      return uow.read(async (r) => planInForce(r, day ?? (await today(r))));
    },

    /** The page images kept with a version, in page order (IMP-5). */
    async pageImages(versionId: Id): Promise<Uint8Array<ArrayBuffer>[]> {
      return uow.read(async (r) =>
        (await r.files.listByVersion(versionId)).filter((f) => f.kind === 'pageImage').map((f) => f.bytes),
      );
    },

    /** Drafts waiting for review, newest first (an import that was not finished). */
    async drafts(): Promise<{ plan: Plan; version: PlanVersion }[]> {
      return uow.read(async (r) => {
        const out: { plan: Plan; version: PlanVersion }[] = [];
        for (const plan of await r.plans.listPlans()) {
          if (plan.deletedAt) continue;
          for (const version of await r.plans.listVersions(plan.id)) {
            if (version.status === 'draft' && !version.deletedAt) out.push({ plan, version });
          }
        }
        return out.sort((a, b) => b.version.updatedAt.localeCompare(a.version.updatedAt));
      });
    },
  };
}

export type PlanUseCases = ReturnType<typeof planUseCases>;
