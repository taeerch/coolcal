/**
 * Workouts (WRK-2, simplified by the owner, DL-108): one checkbox a day, "there was a workout".
 * Ticking writes the day's record, unticking soft-deletes it. Writes announce 'workout'.
 */
import { diaryDayOf, type DiaryDay } from '../../domain/shared/diaryDay';
import type { Id } from '../../domain/shared/id';
import { toInstant } from '../../domain/shared/instant';
import { err, ok, type Result } from '../../domain/shared/result';
import { didWorkout } from '../../domain/workout/workout';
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
    /** Whether the day is marked as a workout day. */
    async day(day: DiaryDay): Promise<boolean> {
      return uow.read(async (r) => didWorkout(await r.workouts.get(day)));
    },

    /** Ticks or unticks the day. A day that has not come yet cannot be marked. */
    async set(day: DiaryDay, done: boolean): Promise<Result<void, 'future'>> {
      let changed = false;
      const result = await uow.write(async (r): Promise<Result<void, 'future'>> => {
        if (day > (await today(r))) return err('future');
        const existing = await r.workouts.get(day);
        if (didWorkout(existing) === done) return ok(undefined);
        changed = true;
        const now = toInstant(clock.now());
        if (existing) {
          const kept = {
            id: existing.id,
            userId: existing.userId,
            createdAt: existing.createdAt,
            updatedAt: now,
            diaryDay: existing.diaryDay,
            value: existing.value,
          };
          await r.workouts.put(done ? kept : { ...kept, deletedAt: now });
        } else {
          const userId = await r.meta.get('userId');
          if (!userId) throw new Error('no local user yet: onboarding must come first');
          await r.workouts.put({
            id: ids.next(),
            userId: userId as Id,
            createdAt: now,
            updatedAt: now,
            diaryDay: day,
            value: 'workout',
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
