/**
 * Workouts (WRK-2): workout A or workout B on a day, or neither (owner, DL-114; first one checkbox, DL-108).
 * Choosing writes the day's record, clearing soft-deletes it. Writes announce 'workout'.
 */
import { diaryDayOf, type DiaryDay } from '../../domain/shared/diaryDay';
import type { Id } from '../../domain/shared/id';
import { toInstant } from '../../domain/shared/instant';
import { err, ok, type Result } from '../../domain/shared/result';
import { workoutOf, type WorkoutKind, type WorkoutValue } from '../../domain/workout/workout';
import type { ChangeBus } from '../changes';
import type { Clock, IdGenerator, Repositories, UnitOfWork } from '../ports';

export interface WorkoutDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly bus: ChangeBus;
}

export function workoutUseCases({ uow, clock, ids, bus }: WorkoutDeps) {
  async function today(r: Repositories): Promise<DiaryDay> {
    const profile = await r.profile.get();
    const at = clock.now();
    return diaryDayOf(at, clock.utcOffsetMinutes(at), profile?.dayStartHour ?? 4);
  }

  return {
    /** The day's workout, or null. */
    async day(day: DiaryDay): Promise<WorkoutValue | null> {
      return uow.read(async (r) => workoutOf(await r.workouts.get(day)));
    },

    /** Marks the day's workout, or clears it (null). A day that has not come yet cannot be marked. */
    async set(day: DiaryDay, value: WorkoutKind | null): Promise<Result<void, 'future'>> {
      let changed = false;
      const result = await uow.write(async (r): Promise<Result<void, 'future'>> => {
        if (day > (await today(r))) return err('future');
        const existing = await r.workouts.get(day);
        if (workoutOf(existing) === value) return ok(undefined);
        changed = true;
        const now = toInstant(clock.now());
        if (existing) {
          const kept = {
            id: existing.id,
            userId: existing.userId,
            createdAt: existing.createdAt,
            updatedAt: now,
            diaryDay: existing.diaryDay,
          };
          await r.workouts.put(value ? { ...kept, value } : { ...kept, value: existing.value, deletedAt: now });
        } else if (value) {
          const userId = await r.meta.get('userId');
          if (!userId) throw new Error('no local user yet: onboarding must come first');
          await r.workouts.put({
            id: ids.next(),
            userId: userId as Id,
            createdAt: now,
            updatedAt: now,
            diaryDay: day,
            value,
          });
        }
        return ok(undefined);
      });
      if (changed) bus.publish(['workout']);
      return result;
    },
  };
}

export type WorkoutUseCases = ReturnType<typeof workoutUseCases>;
