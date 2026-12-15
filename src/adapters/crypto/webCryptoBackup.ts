/**
 * Backup encryption with WebCrypto (ADR 0008): PBKDF2-HMAC-SHA-256 → AES-256-GCM.
 * The envelope header is bound to the ciphertext as additional authenticated data, so changing any
 * parameter in the file makes decryption fail instead of silently using other settings.
 */
import type { BackupCrypto } from '../../application/ports';
import { ENCRYPTED_FORMAT, PBKDF2_ITERATIONS, type EncryptedEnvelope } from '../../domain/backup/envelope';
import { err, ok } from '../../domain/shared/result';

const toBase64 = (bytes: Uint8Array) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromBase64 = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

/** The header fields that must not change, in a fixed order. */
const header = (e: Omit<EncryptedEnvelope, 'ciphertext'>) =>
  new TextEncoder().encode(
    JSON.stringify([e.format, e.kdf.name, e.kdf.hash, e.kdf.iterations, e.kdf.salt, e.cipher.name, e.cipher.iv]),
  );

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase.normalize('NFC')),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** @param iterations only lowered in tests; files always record the value they were made with */
export function webCryptoBackup(iterations: number = PBKDF2_ITERATIONS): BackupCrypto {
  return {
    async encrypt(plaintext, passphrase) {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const head = {
        format: ENCRYPTED_FORMAT,
        kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations, salt: toBase64(salt) },
        cipher: { name: 'AES-GCM', iv: toBase64(iv) },
      } as const;
      const key = await deriveKey(passphrase, salt, iterations);
      const ciphertext = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv, additionalData: header(head) },
        key,
        plaintext,
      );
      return { ...head, ciphertext: toBase64(new Uint8Array(ciphertext)) };
    },

    async decrypt(envelope, passphrase) {
      const key = await deriveKey(passphrase, fromBase64(envelope.kdf.salt), envelope.kdf.iterations);
      try {
        const plain = await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: fromBase64(envelope.cipher.iv), additionalData: header(envelope) },
          key,
          fromBase64(envelope.ciphertext),
        );
        return ok(new Uint8Array(plain));
      } catch {
        // AES-GCM cannot tell a wrong passphrase from a damaged file: both fail the integrity check.
        return err('wrongPassphraseOrDamaged' as const);
      }
    },
  };
}
