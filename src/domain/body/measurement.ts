/**
 * Body measurements (BOD-1…BOD-8, DATA_MODEL §4.6). Trends are per (kind, device) and never merged (BOD-7).
 * Part 2 needs only the record itself: the onboarding weight and waist become the first session (PRO-2).
 */
import type { RecordMeta } from '../shared/record';
import { addDays, type DiaryDay } from '../shared/diaryDay';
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

/** The devices each kind is measured with (BOD-1, BOD-8): body composition comes from the seca report only. */
export const DEVICES_OF: Readonly<Record<MeasurementKind, readonly MeasurementDevice[]>> = {
  weight: ['homeScale', 'seca'],
  waist: ['tape'],
  bodyFatPct: ['seca'],
  muscleMass: ['seca'],
};

/** Plausible values, in canonical units, so a typo (78 → 780) is caught before it bends a trend. */
const LIMITS: Readonly<Record<MeasurementKind, { readonly min: number; readonly max: number }>> = {
  weight: { min: 20, max: 400 },
  waist: { min: 30, max: 250 },
  bodyFatPct: { min: 1, max: 75 },
  muscleMass: { min: 5, max: 200 },
};

export function validMeasurement(kind: MeasurementKind, value: number): boolean {
  const { min, max } = LIMITS[kind];
  return Number.isFinite(value) && value >= min && value <= max;
}

/** A series is one kind from one device: trends are never merged across devices (BOD-7). */
export interface SeriesKey {
  readonly kind: MeasurementKind;
  readonly device: MeasurementDevice;
}

export const SERIES: readonly SeriesKey[] = [
  { kind: 'weight', device: 'homeScale' },
  { kind: 'weight', device: 'seca' },
  { kind: 'waist', device: 'tape' },
  { kind: 'bodyFatPct', device: 'seca' },
  { kind: 'muscleMass', device: 'seca' },
];

const order = (a: Measurement, b: Measurement) =>
  a.diaryDay.localeCompare(b.diaryDay) || a.takenAt.localeCompare(b.takenAt) || a.id.localeCompare(b.id);

/** The live measurements of one series, oldest first. */
export function seriesOf(all: readonly Measurement[], key: SeriesKey): Measurement[] {
  return all.filter((m) => !m.deletedAt && m.kind === key.kind && m.device === key.device).sort(order);
}

/** Fewer than this many measurements: no trend, only "too few measurements" (BOD-4). */
export const MIN_FOR_TREND = 3;
/** The trend line is fitted to the last this many measurements (BOD-4) */
export const TREND_POINTS = 6;

export interface SeriesSummary {
  readonly count: number;
  readonly first: Measurement;
  readonly latest: Measurement;
  /** latest − the one before it; undefined with one measurement */
  readonly sincePrevious?: number;
  /** latest − first; undefined with one measurement */
  readonly sinceStart?: number;
  /**
   * The slope of a straight line fitted to the last TREND_POINTS measurements, per 7 days; only with at least
   * MIN_FOR_TREND measurements spread over more than one day (BOD-4: no moving average, no conclusion from a point)
   */
  readonly perWeek?: number;
  readonly trendPoints?: number;
}

const dayNumber = (d: DiaryDay) => Date.parse(`${d}T00:00:00Z`) / 86_400_000;

/** Least squares over (day, value): the change per day. Undefined when all points are on one day. */
export function slopePerDay(points: readonly { readonly day: DiaryDay; readonly value: number }[]): number | undefined {
  const xs = points.map((p) => dayNumber(p.day));
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = points.reduce((a, p) => a + p.value, 0) / points.length;
  let sxx = 0;
  let sxy = 0;
  points.forEach((p, i) => {
    const dx = (xs[i] ?? mx) - mx;
    sxx += dx * dx;
    sxy += dx * (p.value - my);
  });
  return sxx === 0 ? undefined : sxy / sxx;
}

export function summarizeSeries(series: readonly Measurement[]): SeriesSummary | null {
  const first = series[0];
  const latest = series.at(-1);
  if (!first || !latest) return null;
  const previous = series.at(-2);
  const recent = series.slice(-TREND_POINTS);
  const slope =
    series.length >= MIN_FOR_TREND ? slopePerDay(recent.map((m) => ({ day: m.diaryDay, value: m.value }))) : undefined;
  return {
    count: series.length,
    first,
    latest,
    ...(previous && { sincePrevious: latest.value - previous.value, sinceStart: latest.value - first.value }),
    ...(slope !== undefined && { perWeek: slope * 7, trendPoints: recent.length }),
  };
}

/**
 * The two reminder schedules (BOD-2, US-11): the home-scale weigh-in, and the seca session (seca weight or the
 * waist taken with it). A schedule starts with its first measurement: one never used does not remind.
 */
export interface Due {
  readonly schedule: 'weighIn' | 'seca';
  readonly lastDay: DiaryDay;
  readonly daysSince: number;
}

export function dueReminders(
  all: readonly Measurement[],
  intervals: { readonly weighInIntervalDays: number; readonly secaIntervalDays: number },
  today: DiaryDay,
): Due[] {
  const lastOf = (match: (m: Measurement) => boolean) =>
    all
      .filter((m) => !m.deletedAt && match(m))
      .map((m) => m.diaryDay)
      .sort()
      .at(-1);
  const out: Due[] = [];
  const check = (schedule: Due['schedule'], last: DiaryDay | undefined, interval: number) => {
    if (!last) return;
    const daysSince = Math.round(dayNumber(today) - dayNumber(last));
    if (daysSince >= interval) out.push({ schedule, lastDay: last, daysSince });
  };
  check(
    'weighIn',
    lastOf((m) => m.kind === 'weight' && m.device === 'homeScale'),
    intervals.weighInIntervalDays,
  );
  check(
    'seca',
    lastOf((m) => m.device === 'seca' || m.kind === 'waist'),
    intervals.secaIntervalDays,
  );
  return out;
}

// ---- Charts (BOD-3, BOD-4, DL-107) ----

/** The periods a chart shows (BOD-3). */
export type ChartRange = '3m' | '6m' | '1y' | 'all';
export const CHART_RANGES: readonly ChartRange[] = ['3m', '6m', '1y', 'all'];
const RANGE_DAYS: Record<Exclude<ChartRange, 'all'>, number> = { '3m': 91, '6m': 182, '1y': 365 };

/** The first day a period shows, or undefined for all of it. */
export function rangeStart(range: ChartRange, today: DiaryDay): DiaryDay | undefined {
  return range === 'all' ? undefined : addDays(today, -RANGE_DAYS[range]);
}

/** The measurements of a series from `from` to `to` (both included; either may be open). */
export function inRange(series: readonly Measurement[], from?: DiaryDay, to?: DiaryDay): Measurement[] {
  return series.filter((m) => (!from || m.diaryDay >= from) && (!to || m.diaryDay <= to));
}

export interface TrendLine {
  readonly from: { readonly day: DiaryDay; readonly value: number };
  readonly to: { readonly day: DiaryDay; readonly value: number };
}

/**
 * The straight line fitted to the last TREND_POINTS measurements, drawn between the first and the last of them;
 * none below MIN_FOR_TREND or when they are all on one day (BOD-4).
 */
export function trendLine(series: readonly Measurement[]): TrendLine | undefined {
  if (series.length < MIN_FOR_TREND) return undefined;
  const recent = series.slice(-TREND_POINTS).map((m) => ({ day: m.diaryDay, value: m.value }));
  const slope = slopePerDay(recent);
  const first = recent[0];
  const last = recent.at(-1);
  if (slope === undefined || !first || !last) return undefined;
  const mx = recent.reduce((a, p) => a + dayNumber(p.day), 0) / recent.length;
  const my = recent.reduce((a, p) => a + p.value, 0) / recent.length;
  const at = (d: DiaryDay) => my + slope * (dayNumber(d) - mx);
  return { from: { day: first.day, value: at(first.day) }, to: { day: last.day, value: at(last.day) } };
}

/** Days since 1970, for placing a day on a time axis */
export const dayIndex = dayNumber;
