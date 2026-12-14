# ADR 0008: Backup encryption with WebCrypto (PBKDF2 + AES-GCM)

- **Status:** Accepted
- **Date:** 2026-12-14
- **Related requirements:** DAT-1, DAT-2, NFR-15; threats T3, T4, T7; decision log DL-34

## Context
Backups are saved to Files/iCloud Drive or sent by mail. A backup holds the entire health history, so it should be encrypted with a passphrase by default. The threat model left open the choice between PBKDF2 and Argon2.

## Decision
- Key derivation: **PBKDF2-HMAC-SHA-256, 600,000 iterations**, 16-byte random salt (WebCrypto).
- Encryption: **AES-256-GCM**, 12-byte random IV; the envelope format is in [DATA_MODEL.md §8](../DATA_MODEL.md).
- Encrypted by default. A plaintext export needs an explicit warning. A passphrase strength hint is shown. A forgotten passphrase cannot be recovered, and the UI says so.

## Alternatives considered
| Option | Pros | Cons |
|---|---|---|
| **PBKDF2 (WebCrypto)** | Built into Safari, no dependency, OWASP-recommended iteration count | Not memory-hard, so faster to brute-force on GPUs than Argon2 |
| Argon2id (WASM) | Memory-hard, stronger against GPUs | A WASM dependency; slower and memory-heavy on the phone; more code to trust |
| No encryption | Simplest | A leaked file exposes everything (T4) |

## Rationale
With a decent passphrase, PBKDF2 at 600k iterations is adequate for this threat (a leaked file, not a targeted lab attack). It needs no new dependency. The envelope records the KDF and its parameters, so it can move to Argon2id later without breaking old backups.

## Trade-offs
- Weak passphrases remain the main risk, so guidance is shown.
- Key derivation takes noticeable time on the phone (estimate ~0.5–1 s). That is acceptable for backup and restore; it is measured in Phase 6.

## Consequences
- Restore runs decrypt → validate → migrate → one transaction (T7).
- Round-trip tests with known vectors and a wrong-passphrase test (US-12).
