/**
 * Body measurements (BOD-1…BOD-8, DATA_MODEL §4.6). Trends are per (kind, device) and never merged (BOD-7).
 * Part 2 needs only the record itself: the onboarding weight and waist become the first session (PRO-2).
 */
import type { RecordMeta } from '../shared/record';
import type { DiaryDay } from '../shared/diaryDay';
import type { Id } from '../shared/id';
import type { Instant } from '../shared/instant';

export type MeasurementKind = 'weight' | 'waist' | 'bodyFatPct' | 'muscleMass';
export type MeasurementDevice = 'homeScale' | 'seca' | 'tape';

export interface Measurement extends RecordMeta {
  readonly takenAt: Instant;
  readonly diaryDay: DiaryDay;
  readonly kind: MeasurementKind;
  /** kg, cm, % or kg, by kind (canonical units, PRO-4) */
  readonly value: number;
  readonly device: MeasurementDevice;
  /** Waist is measured at the navel (Q-19) */
  readonly site?: 'navel';
  /** Measurements taken together share a session */
  readonly sessionId?: Id;
  readonly note?: string;
}
