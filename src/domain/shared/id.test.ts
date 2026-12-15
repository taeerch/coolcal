import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { formatUuidV7, isId, uuidV7Time } from './id';
import { isInstant, toInstant } from './instant';
import { err, ok } from './result';

const bytes = (n: number, fill = 0) => new Uint8Array(n).fill(fill);

describe('UUIDv7 IDs (DATA_MODEL §3, CON-8)', () => {
  it('formats the RFC 9562 layout: time, version 7, variant 10', () => {
    const id = formatUuidV7(0x0190_1234_5678, bytes(10, 0xff));
    expect(id).toBe('01901234-5678-7fff-bfff-ffffffffffff');
    expect(isId(id)).toBe(true);
  });

  it('keeps the creation time, so IDs sort by time', () => {
    const t = Date.UTC(2027, 0, 5, 7, 12);
    expect(uuidV7Time(formatUuidV7(t, bytes(10)))).toBe(t);
    expect(formatUuidV7(t, bytes(10, 0xff)) < formatUuidV7(t + 1, bytes(10, 0))).toBe(true);
  });

  it('property: any time and random bytes give a valid ID that round-trips the time', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 ** 48 - 1 }), fc.uint8Array({ minLength: 10, maxLength: 16 }), (t, r) => {
        const id = formatUuidV7(t, r);
        expect(isId(id)).toBe(true);
        expect(uuidV7Time(id)).toBe(t);
      }),
    );
  });

  it('rejects bad input', () => {
    expect(() => formatUuidV7(-1, bytes(10))).toThrow(RangeError);
    expect(() => formatUuidV7(2 ** 48, bytes(10))).toThrow(RangeError);
    expect(() => formatUuidV7(1.5, bytes(10))).toThrow(RangeError);
    expect(() => formatUuidV7(1, bytes(9))).toThrow(RangeError);
  });

  it('isId rejects other UUID versions and junk', () => {
    expect(isId('01901234-5678-4fff-bfff-ffffffffffff')).toBe(false); // v4
    expect(isId('01901234-5678-7fff-7fff-ffffffffffff')).toBe(false); // wrong variant
    expect(isId('01901234-5678-7FFF-BFFF-FFFFFFFFFFFF')).toBe(false); // upper case is not our format
    expect(isId('')).toBe(false);
  });
});

describe('Instant', () => {
  it('stores UTC with milliseconds', () => {
    expect(toInstant(new Date(Date.UTC(2027, 0, 5, 7, 12)))).toBe('2027-01-05T07:12:00.000Z');
  });

  it('accepts only the canonical form', () => {
    expect(isInstant('2027-01-05T07:12:00.000Z')).toBe(true);
    expect(isInstant('2027-01-05T07:12:00Z')).toBe(false);
    expect(isInstant('2027-01-05T09:12:00.000+02:00')).toBe(false);
    expect(isInstant('2027-02-30T07:12:00.000Z')).toBe(false);
  });

  it('rejects an invalid date', () => {
    expect(() => toInstant(new Date('nope'))).toThrow(RangeError);
  });
});

describe('Result', () => {
  it('wraps values and errors', () => {
    expect(ok(1)).toEqual({ ok: true, value: 1 });
    expect(err('x')).toEqual({ ok: false, error: 'x' });
  });
});
