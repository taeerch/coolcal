/**
 * Record IDs are UUIDv7 (RFC 9562), generated on the device (DATA_MODEL §3, DL-30).
 * UUIDv7 starts with the creation time, so IDs sort roughly by creation and work as keys on a future server (CON-8).
 * The domain only formats and checks IDs; the clock and the random bytes come from an adapter, so this stays pure.
 */

export type Id = string & { readonly __brand: 'Id' };

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function isId(value: string): value is Id {
  return UUID_V7.test(value);
}

const MAX_UNIX_MS = 2 ** 48 - 1;

/**
 * @param unixMs milliseconds since 1970-01-01 UTC (48 bits)
 * @param random at least 10 random bytes (74 bits are used)
 */
export function formatUuidV7(unixMs: number, random: Uint8Array): Id {
  if (!Number.isInteger(unixMs) || unixMs < 0 || unixMs > MAX_UNIX_MS) {
    throw new RangeError(`unixMs must be an integer between 0 and 2^48-1, got ${unixMs}`);
  }
  if (random.length < 10) throw new RangeError(`need 10 random bytes, got ${random.length}`);

  const bytes = new Uint8Array(16);
  let ts = unixMs;
  for (let i = 5; i >= 0; i--) {
    bytes[i] = ts % 256;
    ts = Math.floor(ts / 256);
  }
  bytes[6] = 0x70 | ((random[0] ?? 0) & 0x0f); // version 7
  bytes[7] = random[1] ?? 0;
  bytes[8] = 0x80 | ((random[2] ?? 0) & 0x3f); // variant 10
  for (let i = 9; i < 16; i++) bytes[i] = random[i - 6] ?? 0;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}` as Id;
}

/** The creation time encoded in a UUIDv7, in Unix milliseconds. */
export function uuidV7Time(id: Id): number {
  return parseInt(id.slice(0, 8) + id.slice(9, 13), 16);
}
