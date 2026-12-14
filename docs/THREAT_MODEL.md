# Threat Model — Preliminary Security & Privacy Assessment

Status: **Phase 3 version (2026-12-14)** for the MVP architecture in [ARCHITECTURE.md](ARCHITECTURE.md): a local-first PWA, static hosting, no backend. It was updated with the Phase 2 findings: no pdf.js, OCR in a worker, and a CSP tested on the iPhone. Mitigations are **designed, not yet implemented**. Each one has a test or checklist item in [TESTING.md](TESTING.md).

## 1. Assets

| Asset | Sensitivity |
|---|---|
| Body measurements, diet diary, workout and hydration history | **High** (personal health data) |
| Dietitian plan PDFs and their content | High (health data, third-party authored) |
| Backup files | High (a full copy of everything) |
| Application code and deployment integrity | Medium (a tampered app could read all local data) |
| Backup passphrase | High |

## 2. Trust boundaries

1. **Device ↔ hosting origin.** The service worker fetches app code only. No user data is sent.
2. **App ↔ uploaded PDF.** The PDF is untrusted input.
3. **App ↔ backup file.** The backup is untrusted input on restore.
4. **App ↔ external services.** None by default. Optional, later: food APIs, AI extraction.
5. **Developer machine ↔ public repository.**

## 3. Threats and planned mitigations

| # | Threat | Realistic? | Planned mitigation | Residual risk / limitation |
|---|---|---|---|---|
| T1 | Someone with the **unlocked phone** reads data | Medium | Relies on the iOS passcode and Face ID. iOS Data Protection encrypts storage at rest (OS-level). | An app-level PIN in a PWA is a UX lock, not real security: the data stays in the same storage. **Not planned for MVP.** |
| T2 | **Lost or stolen locked phone** | Medium | iOS full-device encryption. Remote wipe via Find My. | Depends on the passcode's strength. |
| T3 | **Data loss** (eviction, reinstall, device loss) | **High** | Persistent storage request (**granted on the owner's iPhone**, Phase 2), backup reminders, **encrypted** exports (**AES-256-GCM, key from PBKDF2-SHA256 with 600,000 iterations via WebCrypto**, ADR 0008), restore tests. | Recovery is only as recent as the last backup. A forgotten passphrase means the backup is unrecoverable, by design. |
| T4 | **Leaked backup file** (e.g. in iCloud Drive or email) | Medium | Encryption on by default, with a plaintext export behind an explicit warning. | A weak passphrase can be brute-forced offline. A strength meter and guidance help. |
| T5 | **Malicious or malformed PDF or image** (decoder exploit, decompression bomb, huge page count) | Low–Med | No PDF library: a byte scanner extracts JPEG streams only (DL-21). File size and page limits (IMP-1); image dimensions are checked before decoding; OCR runs in a **Web Worker** with a timeout and can be terminated; recognised text is plain text, never rendered as HTML. | Image decoding is done by Safari (patched by iOS updates) and by tesseract.js's image code inside the worker sandbox. |
| T6 | **XSS** via food names, notes or PDF text | Medium | React escaping, no `dangerouslySetInnerHTML`, strict CSP (`script-src 'self'`, no `unsafe-inline` or `unsafe-eval`), Trusted Types where supported. | A CSP bypass via a compromised dependency (see T8). |
| T7 | **Malicious backup on restore** | Low | Zod schema validation, size limit, version check and migration, a single transaction (all or nothing). | — |
| T8 | **Supply-chain compromise** (npm package, build pipeline) | Low–Med | Minimal dependencies, committed lockfile, `npm ci`, Dependabot + `npm audit` in CI, pinned GitHub Action SHAs, no runtime CDN scripts, a review of each new dependency. | It can't be fully eliminated: a compromised build serves code that can read all local data. |
| T9 | **Hosting / DNS compromise** serves a tampered app | Low | HTTPS + HSTS, account 2FA on host and registrar, a deploy only from CI on the protected `main` branch. | The service worker caches the tampered version until the next update. |
| T10 | **Privacy leak to third parties** (analytics, fonts, food API queries) | Medium | No analytics, fonts self-hosted, offline food dataset (search queries stay local), CSP `connect-src 'self'`. | — |
| T11 | **AI extraction** leaks document data or is hijacked by prompt injection | n/a in MVP | If ever added: per-upload consent dialog, an explicit disclosure of what is sent, the API key **never** in the client bundle (a user-supplied key or a minimal proxy), the output treated as untrusted and validated against the schema, and full user review. | The provider's data-retention policy applies. |
| T12 | **Secrets or personal data committed to Git** | Medium | `.gitignore` (`/private`, `.env*`, `*.pdf` outside fixtures), gitleaks pre-commit and in CI, synthetic fixtures only. | Git history is permanent: a leak requires a history rewrite + credential rotation. |
| T13 | **Sensitive data in logs** | Low | No remote logging. Console logging is stripped or minimal in production. Errors are shown without data payloads. | — |
| T14 | **Clickjacking** | Low | `frame-ancestors 'none'` (needs response headers → Cloudflare Pages). | — |
| T15 | **Dietitian report over-shares or is sent to the wrong recipient** (WhatsApp/email) | Medium | The user starts each share; the user chooses the range and sections; a preview before sharing; no automatic sending. | Once shared, the report is plaintext outside the app's control. That is inherent to sharing. |
| T16 | **Future server migration** introduces auth/authz flaws | n/a in v1 | Recorded for the v2 threat model: passkeys, per-user authorisation, encryption at rest, privacy-law obligations (A-9). | — |
| T17 | **Broken or stale app version served by the service worker** (availability, e.g. DL-25) | Medium | Workbox precache with revisioned files; navigation network-first; "update available" banner; every SW/storage change tested on the iPhone from the PR preview. | A bad release can still break the app until the next deploy; data is unaffected. |
| T18 | **Restore of an old backup silently overwrites newer data** | Medium | Restore shows the backup date and record counts, and asks for confirmation; it offers to export the current data first. | User error is still possible. |

## 4. Out of scope (explicitly accepted)

- A jailbroken or compromised device, and forensic attackers with device access.
- Nation-state attackers.
- Authentication and authorisation: not needed while there is no server and no remote access. They become mandatory the moment any remote data store is introduced.

## 5. Planned security headers (`_headers`, served by Cloudflare Workers static assets, DL-47)

`Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' blob: data:; worker-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; manifest-src 'self'`
plus `Strict-Transport-Security: max-age=31536000`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` (deny camera, microphone, geolocation and other unused features).

Notes from Phase 2 (verified on the iPhone with the spike's CSP):
- `'wasm-unsafe-eval'` is **required** to compile the OCR and (if ever used) SQLite WebAssembly. It allows WebAssembly compilation only, not JavaScript `eval`. `'unsafe-eval'` and `'unsafe-inline'` scripts stay forbidden.
- tesseract.js runs with `workerBlobURL: false`, so `worker-src 'self'` is enough (no `blob:` workers).
- The spike also allowed `style-src 'unsafe-inline'`; the app will not need it (CSS files only; React sets styles through the DOM, not inline attributes). This is verified in Phase 5 with the E2E zero-violations check.

## 6. STRIDE summary per container

| Container | Spoofing | Tampering | Repudiation | Information disclosure | Denial of service | Elevation of privilege |
|---|---|---|---|---|---|---|
| Static host + service worker | Host/DNS takeover (T9) | Tampered build (T8, T9) | n/a (single user) | None: no user data on the host | Broken SW (T17) | n/a |
| UI + core (main thread) | n/a (no accounts) | XSS changes data (T6) | n/a | XSS reads data (T6); third-party leaks (T10) | Huge input (limits) | XSS → full data access (T6) |
| OCR worker | n/a | Malicious file (T5) | n/a | None: no storage access | Decompression bomb (T5, timeout) | Contained in the worker (T5) |
| IndexedDB | n/a | Unlocked phone (T1) | n/a | Lost phone (T2) | Eviction (T3) | n/a |
| Backup file | n/a | Malicious backup (T7) | n/a | Leaked file (T4) | Lost passphrase (T3) | n/a |
| Dietitian report | n/a | n/a | n/a | Over-sharing (T15) | n/a | n/a |
