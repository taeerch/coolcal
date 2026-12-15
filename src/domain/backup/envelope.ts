/**
 * The encrypted file's outer layer (DATA_MODEL §8, ADR 0008). The cryptography itself is an adapter
 * (WebCrypto); this file only defines and checks the envelope, so a crafted file cannot, for example,
 * demand a billion PBKDF2 iterations and freeze the phone (T7).
 */
import { z } from 'zod';
import { err, ok, type Result } from '../shared/result';
import { MAX_BACKUP_BYTES } from './backup';

export const ENCRYPTED_FORMAT = 'coolcal-backup-encrypted';
export const PBKDF2_ITERATIONS = 600_000;
/** Accepted range when reading a file; anything outside it is refused before any work is done. */
export const MIN_ITERATIONS = 100_000;
export const MAX_ITERATIONS = 5_000_000;

const base64 = z.string().regex(/^[A-Za-z0-9+/]+={0,2}$/);

export const envelopeSchema = z.strictObject({
  format: z.literal(ENCRYPTED_FORMAT),
  kdf: z.strictObject({
    name: z.literal('PBKDF2'),
    hash: z.literal('SHA-256'),
    iterations: z.number().int().min(MIN_ITERATIONS).max(MAX_ITERATIONS),
    salt: base64,
  }),
  cipher: z.strictObject({ name: z.literal('AES-GCM'), iv: base64 }),
  ciphertext: base64,
});
export type EncryptedEnvelope = z.infer<typeof envelopeSchema>;

export type FileKind = { kind: 'encrypted'; envelope: EncryptedEnvelope } | { kind: 'plain'; text: string };

/** Base64 makes the ciphertext a third larger than the backup inside it. */
export const MAX_FILE_CHARS = Math.ceil((MAX_BACKUP_BYTES * 4) / 3) + 4096;

/** Tells an encrypted backup from a plain one; a damaged envelope is 'invalid'. */
export function readBackupFile(
  text: string,
  maxChars: number = MAX_FILE_CHARS,
): Result<FileKind, 'tooLarge' | 'notJson' | 'invalid'> {
  if (text.length > maxChars) return err('tooLarge');
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return err('notJson');
  }
  if (typeof raw === 'object' && raw !== null && (raw as { format?: unknown }).format === ENCRYPTED_FORMAT) {
    const parsed = envelopeSchema.safeParse(raw);
    return parsed.success ? ok({ kind: 'encrypted', envelope: parsed.data }) : err('invalid');
  }
  return ok({ kind: 'plain', text });
}

export type PassphraseStrength = 'tooShort' | 'weak' | 'ok';

/** A simple hint, not a guarantee (ADR 0008): length matters most for a passphrase. */
export function passphraseStrength(passphrase: string): PassphraseStrength {
  const length = [...passphrase].length;
  if (length < 8) return 'tooShort';
  if (length < 12 || new Set(passphrase).size < 6) return 'weak';
  return 'ok';
}
