import type { DiaryDay } from '../shared/diaryDay';
import type { RecordMeta } from '../shared/record';

/** The two workouts of the program (owner, DL-114): one of them, or neither, on a day. */
export type WorkoutKind = 'A' | 'B';
/** 'workout': a day ticked as "there was a workout" before the A/B buttons (DL-108); still counted */
export type WorkoutValue = WorkoutKind | 'workout';

/**
 * The workout of a day (WRK-2): workout A or workout B (owner, DL-114; first a single checkbox, DL-108).
 * One record per diary day; clearing it soft-deletes it. No record means "no data", not a rest day.
 * `sessionId` for exercises can be added later (WRK-4).
 */
export interface WorkoutDay extends RecordMeta {
  readonly diaryDay: DiaryDay;
  readonly value: WorkoutValue;
}

/** The day's workout, or null when none is marked. */
export const workoutOf = (record: WorkoutDay | undefined): WorkoutValue | null =>
  record && !record.deletedAt ? record.value : null;
