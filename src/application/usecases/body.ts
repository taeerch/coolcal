/**
 * Body measurement use cases (BOD-1…BOD-5, BOD-7, BOD-8, US-11): a session from the home scale (weight) or the
 * seca device (weight, and the waist and body composition taken with it), every series with its summary and
 * trend, the reminders that are due, editing and removing a measurement, and the two reminder intervals.
 * Values are stored in kg and cm (PRO-4). Writes announce 'body'.
 */
import {
  dueReminders,
  SERIES,
  seriesOf,
  summarizeSeries,
  validMeasurement,
  type Due,
  type Measurement,
  type MeasurementDevice,
  type MeasurementKind,
  type SeriesKey,
  type SeriesSummary,
} from '../../domain/body/measurement';
import { DEFAULT_SETTINGS } from '../../domain/profile/profile';
import { diaryDayOf, type DiaryDay } from '../../domain/shared/diaryDay';
import type { Id } from '../../domain/shared/id';
import { toInstant } from '../../domain/shared/instant';
import { err, ok, type Result } from '../../domain/shared/result';
import type { UnitSystem } from '../../domain/units/display';
import type { ChangeBus } from '../changes';
import type { Clock, IdGenerator, Repositories, UnitOfWork } from '../ports';

export interface BodyDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly bus: ChangeBus;
}

export interface Series {
  readonly key: SeriesKey;
  /** Oldest first */
  readonly points: readonly Measurement[];
  readonly summary: SeriesSummary;
}

export interface BodyOverview {
  readonly today: DiaryDay;
  readonly units: UnitSystem;
  /** The series with at least one measurement, in a fixed order */
  readonly series: readonly Series[];
  /** Every live measurement, newest first, for the list (BOD-5) */
  readonly measurements: readonly Measurement[];
  readonly due: readonly Due[];
  readonly intervals: { readonly weighInIntervalDays: number; readonly secaIntervalDays: number };
}

/** One session: what was measured together, in kg and cm. */
export interface SessionInput {
  readonly day: DiaryDay;
  /** The weighing device; the waist is always taken with a tape (Q-19) */
  readonly device: 'homeScale' | 'seca';
  readonly weightKg?: number;
  readonly waistCm?: number;
  /** From the seca report only (BOD-8) */
  readonly bodyFatPct?: number;
  readonly muscleMassKg?: number;
  readonly note?: string;
}

export type SessionField = 'weightKg' | 'waistCm' | 'bodyFatPct' | 'muscleMassKg';
export type SessionProblem = 'empty' | 'future' | readonly SessionField[];

const FIELDS: readonly { field: SessionField; kind: MeasurementKind }[] = [
  { field: 'weightKg', kind: 'weight' },
  { field: 'waistCm', kind: 'waist' },
  { field: 'bodyFatPct', kind: 'bodyFatPct' },
  { field: 'muscleMassKg', kind: 'muscleMass' },
];

/** A reminder interval: whole days, from a day to three months. */
export const validInterval = (days: number) => Number.isInteger(days) && days >= 1 && days <= 90;

export function bodyUseCases({ uow, clock, ids, bus }: BodyDeps) {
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

  const changed = () => bus.publish(['body']);

  return {
    async overview(): Promise<BodyOverview> {
      return uow.read(async (r) => {
        const all = (await r.measurements.list()).filter((m) => !m.deletedAt);
        const settings = await r.settings.get();
        const intervals = {
          weighInIntervalDays: settings?.weighInIntervalDays ?? DEFAULT_SETTINGS.weighInIntervalDays,
          secaIntervalDays: settings?.secaIntervalDays ?? DEFAULT_SETTINGS.secaIntervalDays,
        };
        const now = await today(r);
        const series = SERIES.flatMap((key) => {
          const points = seriesOf(all, key);
          const summary = summarizeSeries(points);
          return summary ? [{ key, points, summary }] : [];
        });
        const measurements = [...all].sort(
          (a, b) => b.diaryDay.localeCompare(a.diaryDay) || b.takenAt.localeCompare(a.takenAt),
        );
        return {
          today: now,
          units: (await r.profile.get())?.units ?? 'metric',
          series,
          measurements,
          due: dueReminders(all, intervals, now),
          intervals,
        };
      });
    },

    /** BOD-1, BOD-8: what was measured in one session, all on one day. */
    async addSession(input: SessionInput): Promise<Result<void, SessionProblem>> {
      const given = FIELDS.filter(({ field }) => input[field] !== undefined).filter(
        // Body composition comes from the seca report only.
        ({ kind }) => input.device === 'seca' || kind === 'weight' || kind === 'waist',
      );
      if (given.length === 0) return err('empty');
      const bad = given.filter(({ field, kind }) => !validMeasurement(kind, input[field] ?? NaN)).map((f) => f.field);
      if (bad.length > 0) return err(bad);
      const result = await uow.write(async (r): Promise<Result<void, 'future'>> => {
        if (input.day > (await today(r))) return err('future');
        const user = await userId(r);
        const now = toInstant(clock.now());
        const sessionId = ids.next();
        const note = input.note?.trim();
        for (const { field, kind } of given) {
          const device: MeasurementDevice = kind === 'waist' ? 'tape' : input.device;
          await r.measurements.add({
            id: ids.next(),
            userId: user,
            createdAt: now,
            updatedAt: now,
            takenAt: now,
            diaryDay: input.day,
            kind,
            value: input[field] ?? 0,
            device,
            ...(kind === 'waist' && { site: 'navel' as const }),
            sessionId,
            ...(note && { note }),
          });
        }
        return ok(undefined);
      });
      if (result.ok) changed();
      return result;
    },

    /** BOD-5: a corrected value. */
    async update(id: Id, value: number): Promise<Result<void, 'invalid' | 'notFound'>> {
      const result = await uow.write(async (r): Promise<Result<void, 'invalid' | 'notFound'>> => {
        const m = await r.measurements.get(id);
        if (!m || m.deletedAt) return err('notFound');
        if (!validMeasurement(m.kind, value)) return err('invalid');
        await r.measurements.put({ ...m, value, updatedAt: toInstant(clock.now()) });
        return ok(undefined);
      });
      if (result.ok) changed();
      return result;
    },

    /** BOD-5: removes one measurement (kept as deleted, like every record). */
    async remove(id: Id): Promise<Result<void, 'notFound'>> {
      const result = await uow.write(async (r): Promise<Result<void, 'notFound'>> => {
        const m = await r.measurements.get(id);
        if (!m || m.deletedAt) return err('notFound');
        const now = toInstant(clock.now());
        await r.measurements.put({ ...m, deletedAt: now, updatedAt: now });
        return ok(undefined);
      });
      if (result.ok) changed();
      return result;
    },

    /** BOD-2: how often each reminder comes, in days. */
    async setIntervals(intervals: {
      readonly weighInIntervalDays: number;
      readonly secaIntervalDays: number;
    }): Promise<Result<void, 'invalid' | 'noProfile'>> {
      if (!validInterval(intervals.weighInIntervalDays) || !validInterval(intervals.secaIntervalDays)) {
        return err('invalid');
      }
      const result = await uow.write(async (r) => {
        const settings = await r.settings.get();
        if (!settings) return err('noProfile' as const);
        await r.settings.put({ ...settings, ...intervals, updatedAt: toInstant(clock.now()) });
        return ok(undefined);
      });
      if (result.ok) bus.publish(['body', 'settings']);
      return result;
    },
  };
}

export type BodyUseCases = ReturnType<typeof bodyUseCases>;
