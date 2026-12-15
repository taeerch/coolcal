/**
 * Plan use cases (PLN-1…PLN-6, IMP-6): drafts from import or by hand, activation, the plan in force today.
 * Each write is one transaction and announces 'plan' after it commits.
 */
import {
  activeVersionIdOn,
  duplicateVersion,
  finalizeProblems,
  templateFor,
  type DayTemplate,
  type Plan,
  type PlanProblem,
  type PlanSource,
  type PlanVersion,
  type TargetSet,
} from '../../domain/plan/plan';
import { diaryDayOf, type DiaryDay } from '../../domain/shared/diaryDay';
import type { Id } from '../../domain/shared/id';
import { toInstant } from '../../domain/shared/instant';
import { err, ok, type Result } from '../../domain/shared/result';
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

  return {
    /** A fresh key for a template, meal, component or option added in the editor (DL-31). */
    newKey: (): string => ids.next(),

    /** Saves a new plan with a first draft version, e.g. the result of a PDF import (IMP-3). */
    async createDraft(input: DraftInput): Promise<Id> {
      const versionId = await uow.write(async (r) => {
        const user = await userId(r);
        const at = now();
        const plan: Plan = { id: ids.next(), userId: user, createdAt: at, updatedAt: at, name: input.name.trim() };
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
          dayTemplates: [...input.dayTemplates],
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
      const result = await uow.write(async (r) => {
        const version = await r.plans.getVersion(versionId);
        if (!version || version.deletedAt) return err('notFound' as const);
        if (version.status !== 'draft') return err('notDraft' as const);
        const problems = finalizeProblems(version);
        if (problems.length > 0) return err(problems);
        const at = now();
        await r.plans.putVersion({ ...version, status: 'final', updatedAt: at });
        await r.plans.addActivation({
          id: ids.next(),
          userId: version.userId,
          createdAt: at,
          updatedAt: at,
          planVersionId: version.id,
          effectiveFrom: effectiveFrom ?? (await today(r)),
        });
        for (const plan of await r.plans.listPlans()) {
          if (plan.id !== version.planId && !plan.archivedAt)
            await r.plans.putPlan({ ...plan, archivedAt: at, updatedAt: at });
        }
        const plan = await r.plans.getPlan(version.planId);
        if (plan?.archivedAt) {
          const unarchived: { -readonly [K in keyof Plan]: Plan[K] } = { ...plan, updatedAt: at };
          delete unarchived.archivedAt;
          await r.plans.putPlan(unarchived);
        }
        return ok(undefined);
      });
      if (result.ok) bus.publish(['plan']);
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
