/**
 * Diary-day rules (DATA_MODEL §6, DL-36, US-13).
 * A diary day is the local calendar date after subtracting the day-start hour.
 * It is computed once, when a record is created, and stored; it is never recomputed.
 */

/** 'YYYY-MM-DD' */
export type DiaryDay = string & { readonly __brand: 'DiaryDay' };

const DIARY_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isDiaryDay(value: string): value is DiaryDay {
  const m = DIARY_DAY.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

/**
 * @param instant the moment the record is created
 * @param utcOffsetMinutes local offset from UTC at that moment (e.g. +120 for Israel in winter)
 * @param dayStartHour 0–23; with 4, anything before 04:00 local belongs to the previous day
 */
export function diaryDayOf(instant: Date, utcOffsetMinutes: number, dayStartHour: number): DiaryDay {
  if (!Number.isInteger(dayStartHour) || dayStartHour < 0 || dayStartHour > 23) {
    throw new RangeError(`dayStartHour must be an integer 0–23, got ${dayStartHour}`);
  }
  const shifted = new Date(instant.getTime() + (utcOffsetMinutes - dayStartHour * 60) * 60_000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${String(y).padStart(4, '0')}-${m}-${d}` as DiaryDay;
}

/** Adds whole days to a diary day (calendar arithmetic, no time zones involved). */
export function addDays(day: DiaryDay, days: number): DiaryDay {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10) as DiaryDay;
}

/** 0 = Sunday … 6 = Saturday, for a diary day (calendar date, no time zone involved). */
export function weekdayOf(day: DiaryDay): number {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/**
 * The first day of the week that contains `day` (DATA_MODEL §6).
 * @param weekStart the user's first day of the week, 0 = Sunday (default in Israel) … 6 = Saturday
 */
export function startOfWeek(day: DiaryDay, weekStart: number): DiaryDay {
  if (!Number.isInteger(weekStart) || weekStart < 0 || weekStart > 6) {
    throw new RangeError(`weekStart must be an integer 0–6, got ${weekStart}`);
  }
  return addDays(day, -((weekdayOf(day) - weekStart + 7) % 7));
}

/** 'YYYY-MM': monthly summaries use calendar months of diary days. */
export function monthOf(day: DiaryDay): string {
  return day.slice(0, 7);
}

/** The first and last day of the calendar month that contains `day`. */
export function monthRange(day: DiaryDay): { readonly from: DiaryDay; readonly to: DiaryDay } {
  const [y, m] = day.split('-').map(Number) as [number, number];
  const from = `${monthOf(day)}-01` as DiaryDay;
  const to = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) as DiaryDay;
  return { from, to };
}
