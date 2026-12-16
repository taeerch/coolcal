// Body measurements: series, trend and reminders (BOD-1, BOD-2, BOD-4, BOD-7, US-11). Synthetic values only.
import { describe, expect, it } from 'vitest';
import type { DiaryDay } from '../shared/diaryDay';
import type { Id } from '../shared/id';
import type { Instant } from '../shared/instant';
import {
  dueReminders,
  seriesOf,
  slopePerDay,
  summarizeSeries,
  validMeasurement,
  type Measurement,
} from './measurement';

const at = '2027-01-05T07:00:00.000Z' as Instant;
let n = 0;
const m = (day: string, value: number, over: Partial<Measurement> = {}): Measurement => ({
  id: `m${String(n++).padStart(3, '0')}` as Id,
  userId: 'u' as Id,
  createdAt: at,
  updatedAt: at,
  takenAt: at,
  diaryDay: day as DiaryDay,
  kind: 'weight',
  value,
  device: 'seca',
  ...over,
});
const intervals = { weighInIntervalDays: 7, secaIntervalDays: 14 };

describe('measurements (BOD-1, BOD-4, BOD-7)', () => {
  it('a typo is caught before it bends a trend', () => {
    expect(validMeasurement('weight', 78.4)).toBe(true);
    expect(validMeasurement('weight', 784)).toBe(false);
    expect(validMeasurement('waist', 92)).toBe(true);
    expect(validMeasurement('bodyFatPct', 0)).toBe(false);
    expect(validMeasurement('muscleMass', Number.NaN)).toBe(false);
  });

  it('BOD-7: a series is one kind from one device, oldest first, without deleted ones', () => {
    const all = [
      m('2027-01-10', 80),
      m('2027-01-03', 81),
      m('2027-01-05', 79, { device: 'homeScale' }),
      m('2027-01-07', 70, { deletedAt: at }),
      m('2027-01-07', 90, { kind: 'waist', device: 'tape' }),
    ];
    expect(seriesOf(all, { kind: 'weight', device: 'seca' }).map((x) => x.value)).toEqual([81, 80]);
    expect(seriesOf(all, { kind: 'weight', device: 'homeScale' }).map((x) => x.value)).toEqual([79]);
  });

  it('BOD-4: changes since the one before and the start; a straight-line trend from 3 measurements', () => {
    expect(summarizeSeries([])).toBeNull();
    const one = summarizeSeries([m('2027-01-01', 80)]);
    expect(one).toMatchObject({ count: 1 });
    expect(one?.sincePrevious).toBeUndefined();
    const two = summarizeSeries([m('2027-01-01', 80), m('2027-01-15', 79)]);
    expect(two).toMatchObject({ sincePrevious: -1, sinceStart: -1 });
    expect(two?.perWeek).toBeUndefined();
    // 0.5 kg less every 14 days: −0.25 kg a week.
    const series = [m('2027-01-01', 80), m('2027-01-15', 79.5), m('2027-01-29', 79)];
    const s = summarizeSeries(series);
    expect(s?.perWeek).toBeCloseTo(-0.25);
    expect(s?.trendPoints).toBe(3);
  });

  it('BOD-4: the trend uses the last 6 measurements only, and none from one day', () => {
    const days = ['2026-11-01', '2026-11-08', '2026-11-15', '2026-11-22', '2026-11-29', '2026-12-06', '2026-12-13'];
    // A jump in the first one; then flat: the trend over the last 6 is 0.
    const s = summarizeSeries(days.map((d, i) => m(d, i === 0 ? 90 : 80)));
    expect(s?.perWeek).toBeCloseTo(0);
    expect(s?.trendPoints).toBe(6);
    expect(
      slopePerDay([
        { day: '2027-01-01' as DiaryDay, value: 1 },
        { day: '2027-01-01' as DiaryDay, value: 2 },
      ]),
    ).toBeUndefined();
  });
});

describe('reminders (BOD-2, US-11)', () => {
  it('a schedule never used does not remind; one past its interval does', () => {
    expect(dueReminders([], intervals, '2027-01-20' as DiaryDay)).toEqual([]);
    const all = [m('2027-01-10', 80, { device: 'homeScale' }), m('2027-01-03', 81)];
    expect(dueReminders(all, intervals, '2027-01-16' as DiaryDay)).toEqual([]);
    expect(dueReminders(all, intervals, '2027-01-17' as DiaryDay)).toEqual([
      { schedule: 'weighIn', lastDay: '2027-01-10', daysSince: 7 },
      { schedule: 'seca', lastDay: '2027-01-03', daysSince: 14 },
    ]);
  });

  it('the waist counts for the seca session; a deleted measurement does not', () => {
    const all = [
      m('2027-01-01', 81),
      m('2027-01-10', 90, { kind: 'waist', device: 'tape' }),
      m('2027-01-12', 80, { deletedAt: at }),
    ];
    expect(dueReminders(all, intervals, '2027-01-20' as DiaryDay)).toEqual([]);
    expect(dueReminders(all, intervals, '2027-01-24' as DiaryDay)).toEqual([
      { schedule: 'seca', lastDay: '2027-01-10', daysSince: 14 },
    ]);
  });
});
