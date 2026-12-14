import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { addDays, diaryDayOf, isDiaryDay, type DiaryDay } from './diaryDay';

const ISRAEL_WINTER = 120; // UTC+2
const ISRAEL_SUMMER = 180; // UTC+3

describe('diaryDayOf (US-13, DL-36)', () => {
  it('US-13: a snack at 00:30 local belongs to the previous day with a 04:00 day start', () => {
    // 2027-01-06 00:30 in Israel (UTC+2) = 2027-01-05 22:30 UTC
    expect(diaryDayOf(new Date('2027-01-05T22:30:00Z'), ISRAEL_WINTER, 4)).toBe('2027-01-05');
  });

  it('04:00 local exactly starts the new day', () => {
    expect(diaryDayOf(new Date('2027-01-06T02:00:00Z'), ISRAEL_WINTER, 4)).toBe('2027-01-06');
    expect(diaryDayOf(new Date('2027-01-06T01:59:59Z'), ISRAEL_WINTER, 4)).toBe('2027-01-05');
  });

  it('uses the offset in force at that moment (summer time)', () => {
    // 2027-07-01 03:30 in Israel summer (UTC+3) = 2027-07-01 00:30 UTC → still 30 June
    expect(diaryDayOf(new Date('2027-07-01T00:30:00Z'), ISRAEL_SUMMER, 4)).toBe('2027-06-30');
  });

  it('a day start of 0 is plain local midnight', () => {
    expect(diaryDayOf(new Date('2027-01-05T22:30:00Z'), ISRAEL_WINTER, 0)).toBe('2027-01-06');
  });

  it('rejects an invalid day-start hour', () => {
    expect(() => diaryDayOf(new Date(), 0, 24)).toThrow(RangeError);
    expect(() => diaryDayOf(new Date(), 0, 1.5)).toThrow(RangeError);
  });

  it('property: always returns a valid date, at most one day before the local calendar date', () => {
    fc.assert(
      fc.property(
        fc.date({ min: new Date('2000-01-01Z'), max: new Date('2100-01-01Z'), noInvalidDate: true }),
        fc.integer({ min: -720, max: 840 }),
        fc.integer({ min: 0, max: 23 }),
        (instant, offset, startHour) => {
          const day = diaryDayOf(instant, offset, startHour);
          const local = diaryDayOf(instant, offset, 0);
          expect(isDiaryDay(day)).toBe(true);
          expect(day === local || day === addDays(local, -1)).toBe(true);
        },
      ),
    );
  });
});

describe('isDiaryDay', () => {
  it('accepts real dates and rejects impossible ones', () => {
    expect(isDiaryDay('2028-02-29')).toBe(true);
    expect(isDiaryDay('2027-02-29')).toBe(false);
    expect(isDiaryDay('2027-1-5')).toBe(false);
  });
});

describe('addDays', () => {
  it('crosses month and year boundaries', () => {
    expect(addDays('2026-12-31' as DiaryDay, 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01' as DiaryDay, -1)).toBe('2027-02-28');
  });
});
