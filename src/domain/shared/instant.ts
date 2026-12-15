/**
 * An absolute moment, stored as ISO-8601 UTC with milliseconds, e.g. '2027-01-05T07:12:00.000Z' (DATA_MODEL §3).
 * The local clock time is kept separately as an offset (tzOffsetMin), so travel never changes stored data (US-13).
 */

export type Instant = string & { readonly __brand: 'Instant' };

const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

export function isInstant(value: string): value is Instant {
  if (!INSTANT.test(value)) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString() === value;
}

export function toInstant(date: Date): Instant {
  if (Number.isNaN(date.getTime())) throw new RangeError('invalid date');
  return date.toISOString() as Instant;
}
