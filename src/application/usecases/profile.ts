/**
 * Onboarding, preferences, goal and storage use cases (PRO-1…PRO-5, DAT-6, ARCHITECTURE §4.4).
 * Each write runs in one transaction and announces its topics only after it commits.
 */
import { validTargetMl } from '../../domain/water/water';
import {
  DEFAULT_SETTINGS,
  goalOn,
  parseOnboarding,
  preferenceProblems,
  type Goal,
  type OnboardingField,
  type PreferenceProblem,
  type Preferences,
  type Settings,
  type UserProfile,
} from '../../domain/profile/profile';
import type { Measurement } from '../../domain/body/measurement';
import { diaryDayOf, type DiaryDay } from '../../domain/shared/diaryDay';
import type { Id } from '../../domain/shared/id';
import { toInstant } from '../../domain/shared/instant';
import type { RecordMeta } from '../../domain/shared/record';
import { err, ok, type Result } from '../../domain/shared/result';
import type { ChangeBus } from '../changes';
import type { Clock, IdGenerator, StoragePersistence, StorageStatus, UnitOfWork } from '../ports';

export interface Deps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly storage: StoragePersistence;
  readonly bus: ChangeBus;
}

export interface AppState {
  /** undefined until onboarding is completed */
  readonly profile?: UserProfile;
  readonly settings?: Settings;
  readonly goal: Goal | null;
  readonly today: DiaryDay;
}

export function profileUseCases({ uow, clock, ids, storage, bus }: Deps) {
  const today = (preferences?: Pick<Preferences, 'dayStartHour'>): DiaryDay => {
    const now = clock.now();
    return diaryDayOf(now, clock.utcOffsetMinutes(now), preferences?.dayStartHour ?? 4);
  };

  const meta = (userId: Id): RecordMeta => {
    const at = toInstant(clock.now());
    return { id: ids.next(), userId, createdAt: at, updatedAt: at };
  };

  return {
    async getAppState(): Promise<AppState> {
      return uow.read(async (r) => {
        const [profile, settings, goals] = await Promise.all([r.profile.get(), r.settings.get(), r.goals.list()]);
        const day = today(profile);
        return { goal: goalOn(goals, day), today: day, ...(profile && { profile }), ...(settings && { settings }) };
      });
    },

    /** PRO-1, PRO-2: profile, settings, first goal and the first measurement session, in one transaction. */
    async completeOnboarding(input: unknown): Promise<Result<void, OnboardingField[] | 'alreadyDone'>> {
      const now = clock.now();
      const yearMonth = diaryDayOf(now, clock.utcOffsetMinutes(now), 0).slice(0, 7);
      const parsed = parseOnboarding(input, yearMonth);
      if (!parsed.ok) return parsed;
      const data = parsed.value;

      const result = await uow.write(async (r) => {
        if (await r.profile.get()) return err('alreadyDone' as const);
        const userId = ids.next();
        await r.meta.put('userId', userId);

        const profile: UserProfile = {
          ...meta(userId),
          ...data.preferences,
          ...(data.birthYearMonth !== undefined && { birthYearMonth: data.birthYearMonth }),
          ...(data.heightCm !== undefined && { heightCm: data.heightCm }),
        };
        await r.profile.put(profile);
        await r.settings.put({ ...meta(userId), ...DEFAULT_SETTINGS });

        const day = today(profile);
        await r.goals.add({ ...meta(userId), goal: data.goal, effectiveFrom: day });

        const takenAt = toInstant(now);
        const sessionId = ids.next();
        const session: Measurement[] = [];
        if (data.weightKg !== undefined) {
          session.push({
            ...meta(userId),
            takenAt,
            diaryDay: day,
            sessionId,
            kind: 'weight',
            value: data.weightKg,
            device: data.weightDevice,
          });
        }
        if (data.waistCm !== undefined) {
          session.push({
            ...meta(userId),
            takenAt,
            diaryDay: day,
            sessionId,
            kind: 'waist',
            value: data.waistCm,
            device: 'tape',
            site: 'navel',
          });
        }
        for (const m of session) await r.measurements.add(m);
        return ok(undefined);
      });

      if (result.ok) bus.publish(['settings', 'body']);
      return result;
    },

    /** PRO-3, PRO-4, I18N-1, I18N-4: language, units, week start and day-start hour. */
    async updatePreferences(changes: Partial<Preferences>): Promise<Result<void, PreferenceProblem[] | 'noProfile'>> {
      const problems = preferenceProblems(changes);
      if (problems.length > 0) return err(problems);
      const result = await uow.write(async (r) => {
        const profile = await r.profile.get();
        if (!profile) return err('noProfile' as const);
        await r.profile.put({ ...profile, ...changes, updatedAt: toInstant(clock.now()) });
        return ok(undefined);
      });
      if (result.ok) bus.publish(['settings']);
      return result;
    },

    /** HYD-1, DL-48: the size of one glass of water. */
    async updateWaterGlass(ml: number): Promise<Result<void, 'invalid' | 'noProfile'>> {
      if (!Number.isFinite(ml) || ml < 10 || ml > 2000) return err('invalid');
      const result = await uow.write(async (r) => {
        const settings = await r.settings.get();
        if (!settings) return err('noProfile' as const);
        await r.settings.put({ ...settings, waterGlassMl: ml, updatedAt: toInstant(clock.now()) });
        return ok(undefined);
      });
      if (result.ok) bus.publish(['settings', 'water']);
      return result;
    },

    /** HYD-3: the daily water target in ml, or null for none. */
    async updateWaterTarget(ml: number | null): Promise<Result<void, 'invalid' | 'noProfile'>> {
      if (ml !== null && !validTargetMl(ml)) return err('invalid');
      const result = await uow.write(async (r) => {
        const settings = await r.settings.get();
        if (!settings) return err('noProfile' as const);
        const next: { -readonly [K in keyof typeof settings]: (typeof settings)[K] } = {
          ...settings,
          updatedAt: toInstant(clock.now()),
        };
        if (ml === null) delete next.waterTargetMl;
        else next.waterTargetMl = ml;
        await r.settings.put(next);
        return ok(undefined);
      });
      if (result.ok) bus.publish(['settings', 'water']);
      return result;
    },

    /** PRO-3: a new goal from today; earlier days keep their goal. */
    async changeGoal(goal: Goal): Promise<Result<void, 'noProfile'>> {
      const result = await uow.write(async (r) => {
        const profile = await r.profile.get();
        if (!profile) return err('noProfile' as const);
        await r.goals.add({ ...meta(profile.userId), goal, effectiveFrom: today(profile) });
        return ok(undefined);
      });
      if (result.ok) bus.publish(['settings']);
      return result;
    },

    /** DAT-6: ask the browser to keep our data; the result is shown in Settings. */
    async requestPersistence(): Promise<StorageStatus> {
      await storage.request();
      const status = await storage.status();
      bus.publish(['settings']);
      return status;
    },

    storageStatus(): Promise<StorageStatus> {
      return storage.status();
    },
  };
}

export type ProfileUseCases = ReturnType<typeof profileUseCases>;
