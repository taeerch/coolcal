// Backup encryption (ADR 0008, DAT-1): round trip, wrong passphrase, tampering. Uses the platform's WebCrypto.
/* eslint-disable @typescript-eslint/no-explicit-any -- these tests corrupt parsed JSON on purpose; a typed view would hide what is broken */
import { describe, expect, it } from 'vitest';
import { envelopeSchema, MIN_ITERATIONS, PBKDF2_ITERATIONS } from '../../domain/backup/envelope';
import { webCryptoBackup } from './webCryptoBackup';

const plain = new TextEncoder().encode('{"synthetic":"backup","emoji":"🥗","hebrew":"שלום"}');
const text = (r: { ok: boolean; value?: Uint8Array }) => (r.ok && r.value ? new TextDecoder().decode(r.value) : r);
const fast = webCryptoBackup(MIN_ITERATIONS); // the lowest count a file may declare, to keep tests quick

describe('webCryptoBackup', () => {
  it('decrypts what it encrypted, and the envelope passes its own schema', async () => {
    const env = await fast.encrypt(plain, 'correct horse battery');
    expect(envelopeSchema.safeParse(env).success).toBe(true);
    expect(env.kdf.iterations).toBe(MIN_ITERATIONS);
    expect(text(await fast.decrypt(env, 'correct horse battery'))).toBe(new TextDecoder().decode(plain));
  });

  it('uses a fresh salt and IV every time, and the ciphertext does not contain the text', async () => {
    const a = await fast.encrypt(plain, 'correct horse battery');
    const b = await fast.encrypt(plain, 'correct horse battery');
    expect(a.kdf.salt).not.toBe(b.kdf.salt);
    expect(a.cipher.iv).not.toBe(b.cipher.iv);
    expect(atob(a.ciphertext)).not.toContain('synthetic');
  });

  it('a wrong passphrase fails without revealing anything', async () => {
    const env = await fast.encrypt(plain, 'correct horse battery');
    expect(await fast.decrypt(env, 'correct horse batterY')).toEqual({ ok: false, error: 'wrongPassphraseOrDamaged' });
  });

  it('the passphrase is compared after Unicode normalization', async () => {
    const env = await fast.encrypt(plain, 'café au lait 12');
    expect((await fast.decrypt(env, 'café au lait 12')).ok).toBe(true);
  });

  it.each([
    [
      'a changed ciphertext byte',
      (e: any) => {
        const bytes = Uint8Array.from(atob(e.ciphertext), (c) => c.charCodeAt(0));
        bytes[0] = (bytes[0] ?? 0) ^ 1;
        e.ciphertext = btoa(String.fromCharCode(...bytes));
      },
    ],
    ['a changed IV', (e: any) => (e.cipher.iv = btoa('x'.repeat(12)))],
    ['a changed iteration count (header is authenticated)', (e: any) => (e.kdf.iterations += 1)],
  ])('detects tampering: %s', async (_what, tamper) => {
    const env = structuredClone(await fast.encrypt(plain, 'correct horse battery'));
    tamper(env);
    expect(await fast.decrypt(env, 'correct horse battery')).toEqual({ ok: false, error: 'wrongPassphraseOrDamaged' });
  });

  it('the default is the full 600,000 iterations', async () => {
    const env = await webCryptoBackup().encrypt(plain, 'correct horse battery');
    expect(env.kdf.iterations).toBe(PBKDF2_ITERATIONS);
    expect((await webCryptoBackup().decrypt(env, 'correct horse battery')).ok).toBe(true);
  });
});
