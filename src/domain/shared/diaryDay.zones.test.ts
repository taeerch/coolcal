// Day boundaries around midnight, the day-start hour and DST changes in real time zones (DATA_MODEL §6).
// The oracle reads the local wall-clock time from Intl, independently of diaryDayOf's offset arithmetic.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { diaryDayOf, monthOf, startOfWeek, weekdayOf, type DiaryDay } from './diaryDay';

function wallClock(instant: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { y: get('year'), mo: get('month'), d: get('day'), h: get('hour'), mi: get('minute'), s: get('second') };
}

/** The UTC offset in minutes that the zone uses at this instant (what the platform adapter will supply). */
function offsetMinutes(instant: Date, timeZone: string): number {
  const w = wallClock(instant, timeZone);
  const asUtc = Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s);
  return Math.round((asUtc - Math.floor(instant.getTime() / 1000) * 1000) / 60_000);
}

/** Oracle: the local calendar date of (local wall time − dayStartHour). */
function expectedDay(instant: Date, timeZone: string, dayStartHour: number): string {
  const w = wallClock(instant, timeZone);
  const shifted = new Date(Date.UTC(w.y, w.mo - 1, w.d, w.h - dayStartHour, w.mi));
  return shifted.toISOString().slice(0, 10);
}

const ZONES = ['Asia/Jerusalem', 'Europe/London'] as const;

describe('diaryDayOf in real time zones', () => {
  it('Israel: offsets around the 2027 DST changes are what the adapter will see', () => {
    expect(offsetMinutes(new Date('2027-03-25T12:00:00Z'), 'Asia/Jerusalem')).toBe(120);
    expect(offsetMinutes(new Date('2027-03-27T12:00:00Z'), 'Asia/Jerusalem')).toBe(180);
    expect(offsetMinutes(new Date('2027-11-01T12:00:00Z'), 'Asia/Jerusalem')).toBe(120);
  });

  for (const zone of ZONES) {
    it(`${zone}: matches the wall-clock oracle for any instant in 2026–2028 and any day-start hour`, () => {
      fc.assert(
        fc.property(
          fc.integer({ min: Date.UTC(2026, 0, 1), max: Date.UTC(2028, 11, 31) }),
          fc.integer({ min: 0, max: 23 }),
          (ms, hour) => {
            const instant = new Date(ms);
            expect(diaryDayOf(instant, offsetMinutes(instant, zone), hour)).toBe(expectedDay(instant, zone, hour));
          },
        ),
        { numRuns: 2000 },
      );
    });

    it(`${zone}: every minute of both 2027 DST-change nights`, () => {
      const nights =
        zone === 'Asia/Jerusalem'
          ? ['2027-03-25T20:00:00Z', '2027-10-30T20:00:00Z']
          : ['2027-03-27T20:00:00Z', '2027-10-30T20:00:00Z'];
      for (const start of nights) {
        for (let m = 0; m < 12 * 60; m++) {
          const instant = new Date(Date.parse(start) + m * 60_000);
          expect(diaryDayOf(instant, offsetMinutes(instant, zone), 4)).toBe(expectedDay(instant, zone, 4));
        }
      }
    });
  }
});

describe('weeks and months (summaries)', () => {
  const day = (s: string) => s as DiaryDay;

  it('knows the weekday of a date', () => {
    expect(weekdayOf(day('2027-01-03'))).toBe(0); // a Sunday
    expect(weekdayOf(day('2027-01-08'))).toBe(5); // a Friday
  });

  it('a Sunday-start week contains Sunday to Saturday', () => {
    expect(startOfWeek(day('2027-01-03'), 0)).toBe('2027-01-03');
    expect(startOfWeek(day('2027-01-09'), 0)).toBe('2027-01-03');
    expect(startOfWeek(day('2027-01-10'), 0)).toBe('2027-01-10');
  });

  it('a Monday-start week crosses months and years correctly', () => {
    expect(startOfWeek(day('2027-01-02'), 1)).toBe('2026-12-28');
  });

  it('property: the week start is on the chosen weekday and at most 6 days earlier', () => {
    fc.assert(
      fc.property(
        fc.date({ min: new Date('2000-01-01'), max: new Date('2099-12-31'), noInvalidDate: true }),
        fc.integer({ min: 0, max: 6 }),
        (d, ws) => {
          const today = d.toISOString().slice(0, 10) as DiaryDay;
          const start = startOfWeek(today, ws);
          expect(weekdayOf(start)).toBe(ws);
          const diff = (Date.parse(today) - Date.parse(start)) / 86_400_000;
          expect(diff).toBeGreaterThanOrEqual(0);
          expect(diff).toBeLessThanOrEqual(6);
        },
      ),
    );
  });

  it('rejects an invalid week start', () => {
    expect(() => startOfWeek(day('2027-01-03'), 7)).toThrow(RangeError);
  });

  it('month of a day', () => {
    expect(monthOf(day('2027-02-28'))).toBe('2027-02');
  });
});
