import type { DiaryDay } from '../shared/diaryDay';
import type { RecordMeta } from '../shared/record';

/**
 * A day with a workout (WRK-2, simplified by the owner, DL-108): one checkbox, "there was a workout".
 * One record per diary day; unticking soft-deletes it. No record means "no data", not a rest day.
 * `value` leaves room for the A/B program later (WRK-1, WRK-2), and `sessionId` for exercises (WRK-4).
 */
export interface WorkoutDay extends RecordMeta {
  readonly diaryDay: DiaryDay;
  readonly value: 'workout';
}

export const didWorkout = (record: WorkoutDay | undefined): boolean => record !== undefined && !record.deletedAt;
