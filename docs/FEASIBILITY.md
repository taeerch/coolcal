# Feasibility, Architecture Options, Cost and Risk (Preliminary)

Status: **Draft — preliminary, for review.** These are recommendations, not final decisions. Final decisions will be recorded as ADRs in [adr/](adr/) after review.

**How to read the evidence labels:**
- **Verified** — a stable, well-documented fact (as of the knowledge date).
- **To verify** — believed correct, but must be confirmed in the Phase 2 spike on the real device.
- **Estimate** — a judgement call.

---

## 1. Architecture approaches

| Criterion | PWA (local-first) | Native iOS (Swift) | Cross-platform (React Native / Flutter) | Cloud-backed web app |
|---|---|---|---|---|
| Install on iPhone | Safari → Share → Add to Home Screen. No Apple account. | Needs Xcode **on a Mac**. Free Apple ID: app expires every **7 days** (Verified). Paid program: $99/yr (Verified). | Same as native for iOS: needs a Mac or a paid cloud build service, plus signing. | Same as PWA. |
| Dev complexity (Windows host) | Low. All tooling runs on Windows. | Not possible without a Mac. | High. iOS builds still need a Mac or EAS/Codemagic. | Medium: frontend + backend + auth. |
| Offline | Full, via Service Worker + IndexedDB. | Full. | Full. | Partial unless local-first is added. |
| Data persistence | Best-effort by default. Home-screen apps are not subject to Safari's 7-day eviction; `navigator.storage.persist()` is available (To verify on device). | Strong (app sandbox, included in iCloud device backup). | Strong. | Strong (server). |
| Backup/recovery | Manual or reminded export to Files/iCloud Drive. | Automatic with iCloud device backup. | Automatic. | Server backups. |
| Privacy | Excellent: data never leaves the device. | Excellent. | Excellent. | Weaker: health data held by a third party. |
| Security surface | Small: static files, no server. | Small. | Small. | Large: auth, API, DB, secrets. |
| Recurring cost | $0 | $0 with 7-day re-signing, or $99/yr | $0–$99/yr + possible build service | $0–$25/mo (free tiers have limits and change) |
| Device APIs | Limited: no HealthKit; Web Push only for home-screen apps (iOS 16.4+). | Full (HealthKit, widgets). | Near-full. | Limited. |
| Path to multi-user | Add sync backend later (repository abstraction). | Add backend. | Add backend. | Native fit. |
| Portfolio value | High if well-engineered (offline, data integrity, security headers). | High, but invisible to reviewers without a device. | Medium–high. | High, but more to defend. |

### Recommendation: **Local-first PWA, statically hosted, no backend**
*Owner answers (no Mac, one iPhone, no external data transfer) confirm this direction. The Phase 2 storage spike is still pending.*

Rationale:
- It is the only option that works well from a Windows development machine with $0 recurring cost and no 7-day re-signing (CON-1, CON-2).
- No backend means no server-side health data, no authentication to build, and no secrets in production. Most of the threat surface disappears (CON-3).
- The requirements need no server feature. The single user and single device (Q-5) make sync unnecessary.

Main trade-off: **data durability depends on the browser's storage** and on the user making backups. iOS device backups do **not** reliably include PWA storage (To verify). The mitigation is making backup a first-class feature delivered early (DAT-1, DAT-5, DAT-6), not an afterthought.

What would change the recommendation:
- **A Mac plus willingness to pay $99/yr** → native SwiftUI becomes competitive (better durability, HealthKit).
- **A need for multiple devices** → a sync backend is needed (see §7).

### Internal structure: modular monolith, hexagonal ("ports and adapters")

```
UI (React components, routes)
  └─▶ Application layer (use cases: logFood, activatePlan, exportBackup…)
        └─▶ Domain (pure TS: entities, unit math, nutrient calc, plan rules, versioning)
        └─▶ Ports (interfaces): Repositories, FoodCatalogue, PdfExtractor, Clock, Crypto
              └─▶ Adapters: IndexedDB repo · bundled dataset · pdf.js worker · WebCrypto
```
The domain has no browser, UI or storage imports, and lint rules enforce this. As a result, the domain is fully unit-testable, and a future server-sync adapter or SQLite adapter can replace a storage adapter without touching business rules.

---

## 2. Technology stack (preliminary)

| Concern | Proposed | Alternatives considered | Why |
|---|---|---|---|
| Language | **TypeScript (strict)** | JavaScript | Types matter for unit and quantity correctness and for a domain-heavy codebase. |
| UI framework | **React (19 at Phase 5) + Vite** | Svelte/SvelteKit, Preact, Solid | Mature, accessible component ecosystem, strong testing tools, recognised by reviewers. Svelte would give a smaller bundle; we accept the bundle cost (NFR-16 budget still holds). *Popularity is a factor only through the stated portfolio requirement.* |
| PWA tooling | **vite-plugin-pwa (Workbox)** | Hand-written service worker | Precaching and update flow are easy to get subtly wrong by hand. |
| Local storage | **IndexedDB via Dexie** | SQLite-WASM on OPFS, localStorage | IndexedDB is the most proven persistence on iOS Safari. SQLite-WASM gives real SQL and constraints, but OPFS behaviour on iOS is the riskier dependency (To verify). Repositories sit behind ports, so a migration later stays possible. **Phase 2 spike will compare both.** |
| Validation | **Zod** at every boundary (import, backup restore, forms) | Valibot, hand-written | Single source for runtime validation + types. |
| PDF text | **pdf.js** in a Web Worker | pdf-lib (no text extraction), server-side tools | Runs on-device (privacy) and is mature. |
| OCR (post-MVP) | **tesseract.js** with `heb`+`eng` models, lazy-loaded | Cloud OCR | On-device for privacy. Model files are several MB, which is acceptable when lazy-loaded (Estimate). |
| Charts | **uPlot** or lightweight SVG | Recharts, Chart.js | Small. Decided in Phase 4. |
| i18n | **i18next** (or a minimal in-house map) | FormatJS | **Hebrew is the default locale.** `dir="rtl"` at the root, logical CSS, `Intl` for numbers and dates. |
| Dietitian report | **RTL HTML report → browser print-to-PDF**, shared via the Web Share API; CSV with UTF-8 BOM | jsPDF / pdfmake in JS | JS PDF libraries handle Hebrew shaping and RTL poorly (fonts must be embedded; bidi is often wrong). The browser already renders Hebrew perfectly, and iOS can save or share any page as PDF. That means zero dependencies. Trade-off: slightly less control over pagination. |
| Unit tests | **Vitest** | Jest | Native to Vite. |
| E2E | **Playwright** with the **WebKit** engine | Cypress | WebKit closely approximates iOS Safari. Real-device manual tests still required. |
| Lint/format | ESLint (+ boundaries plugin) + Prettier | Biome | Boundary rules enforce the layering. |
| CI | **GitHub Actions** | — | Free for public repos. |
| Hosting | **Cloudflare Pages** | GitHub Pages, Netlify | Free, HTTPS, supports a `_headers` file for CSP/HSTS. GitHub Pages can't set response headers (Verified), so CSP would have to live in a `<meta>` tag, which can't express `frame-ancestors`. |

Dependency budget: every runtime dependency needs a written justification in the PR that adds it.

---

## 3. PDF extraction approaches

| Approach | Accuracy | Privacy | Cost | Notes |
|---|---|---|---|---|
| pdf.js text + layout heuristics (on-device) | Good for consistent layouts; fragile across dietitians (Estimate) | ✅ local | $0 | Hebrew: pdf.js can return RTL text in **visual order**, so it must be run through the Unicode bidi algorithm and items grouped by position. **Main technical risk.** |
| + tesseract.js OCR for scans | Medium on tables, lower on mixed Hebrew/numbers (Estimate) | ✅ local | $0 | Slow on phone (seconds per page). Lazy load. |
| LLM structuring (e.g. Claude API) | Likely best on varied layouts (Estimate) | ❌ document leaves the device | Per-call API cost; needs an API key → a backend proxy or a user-supplied key | Prompt injection: the document is untrusted. Output must be schema-validated and still fully reviewed by the user. Opt-in only (Q-6). |
| Manual entry with a fast editor | Perfect (user-typed) | ✅ | $0 | Always available. This is the fallback **and** the review UI. |

**Finding (2026-12-14):** the real plan PDF is **image-only**. Each page is one embedded raster image and there is no text layer, so text extraction returns nothing. See [research/plan-pdf-analysis.md](research/plan-pdf-analysis.md).

**Recommendation (updated):** the review/edit UI is the product; extraction only pre-fills it.
1. Build the manual editor first.
2. Import pipeline: pdf.js renders each page (or takes the embedded image) → **tesseract.js `heb`+`eng` OCR in a Web Worker** → line-based parser (meal headings, `/`-separated options, quantities) → draft with confidence flags → review next to the page image.
3. Phase 2 measures field-level OCR accuracy and speed on iPhone against the real plan, locally, without committing it.

**Honest trade-off:** the plan is only ~2 pages and changes rarely. Manual entry in a good editor may take 10–15 minutes (Estimate). OCR import is worth building only if it is clearly faster *including* the corrections. If Phase 2 shows poor accuracy, the fallback is "manual editor with the PDF image shown alongside".

---

## 4. Nutritional data sources

| Source | Reliability | Coverage | Licence | API / access | Cost | Regional fit |
|---|---|---|---|---|---|---|
| **USDA FoodData Central** — Foundation + SR Legacy | High (lab/curated) | ~8k generic foods, raw **and** cooked variants | **CC0 / public domain** (Verified) | REST API (free key, ~1,000 req/hr) and **bulk download** | $0 | US foods, English names |
| USDA FDC — Branded | Medium (manufacturer-supplied) | Large, US products | CC0 | Same | $0 | Low for Israel |
| **Israeli MoH "Tzameret"** food composition DB | High (national DB) | ~4.5k foods, **Hebrew names**, local products (Estimate) | **To verify** (published via data.gov.il) | Bulk file (To verify) | $0 | **High** |
| Open Food Facts | Variable (crowdsourced) | Very large, barcodes, includes Israel | ODbL (attribution and share-alike on the DB) | Open API | $0 | Medium |
| Product labels (manual) | High for that product | Per product | n/a | n/a | $0 | High |

**Recommendation:**
1. **Bundle a pruned offline snapshot** (5 core nutrients + metadata) of USDA Foundation/SR Legacy and, if the licence permits, Tzameret, generated at build time by a reproducible script. Estimated a few MB uncompressed, cached by the service worker. Benefits: search works offline, **food searches never leak to a third party**, and no API key is needed in the client.
2. Manual label entry for branded and local products.
3. Open Food Facts / barcode lookups are post-MVP and explicitly marked "community data, not verified".
4. Every profile stores `source`, `sourceVersion`, `sourceId`, `basis`, `state`, `capturedAt` (NUT-3).

---

## 5. Cost breakdown

| Item | One-off | Recurring | Evidence |
|---|---|---|---|
| Hosting (Cloudflare Pages / GitHub Pages) | $0 | $0 | Verified (free tiers; terms may change) |
| HTTPS certificate | $0 | $0 | Included by host |
| Custom domain (optional) | — | ~$10–15/yr | Estimate |
| GitHub repo + Actions (public) | $0 | $0 | Verified |
| Apple Developer Program | — | **Not needed** for the PWA ($99/yr if native) | Verified |
| Nutrition data | $0 | $0 | USDA CC0; Tzameret to verify |
| OCR | $0 | $0 | On-device |
| AI extraction (if ever enabled) | — | Small per document (cents per plan, Estimate) | Opt-in only |
| **Total (recommended path)** | **$0** | **$0–15/yr** | |

Development effort for the MVP is roughly 120–200 hours for one developer (Estimate). Uncertainty is concentrated in PDF import and charts/UX polish.

---

## 6. Risk register

| # | Risk | L | I | Mitigation |
|---|---|---|---|---|
| R1 | **iOS evicts or loses PWA storage** (e.g. reinstall, "Clear History", storage pressure) | M | **H** | Home-screen install, `storage.persist()`, backup reminders, encrypted export to Files/iCloud Drive, restore tested in CI and on device. |
| R2 | **Confirmed: the real plan PDF is image-only**, so OCR is required. Hebrew OCR may misread numbers and units (150 vs 50, ג' vs ר', % signs). | H | M | Clean renders help; number/unit validation (IMP-12); side-by-side review with the page image; Phase 2 accuracy measurement; manual-entry fallback. |
| R3 | Plan layouts vary too much for heuristics | M | M | Editor-first design; import is assistive only. Measure accuracy before investing more. |
| R4 | Raw/cooked mismatch gives wrong numbers (2–3× for grains) | M | H | State is a required field; the matcher blocks mismatches; dedicated tests. |
| R5 | Tzameret licence or format unusable | M | M | Fall back to USDA + manual entry; re-check alternatives. |
| R6 | Scope creep (16 future features listed) | H | M | Strict MVP list; changes go through ROADMAP review. |
| R7 | Supply-chain compromise via npm dependency | L | H | Minimal deps, lockfile, `npm audit` / Dependabot in CI, strict CSP, no runtime CDNs. |
| R8 | iOS Safari WebKit quirks (OPFS, workers, PWA updates) | M | M | Phase 2 on-device spike; Playwright WebKit runs; manual device checklist. |
| R9 | Time zones / DST errors in daily totals | M | M | Store the diary day as an explicit local date; property-based tests over DST transitions. |
| R10 | Repo corruption from OneDrive sync | M | M | Move the project out of OneDrive (Q-17). |
| R11 | Accidental commit of a real plan or personal data | M | H | `.gitignore` for `/private`, synthetic fixtures only, pre-commit secret scan (gitleaks). |
| R12 | Hebrew dietitian report renders badly as PDF or CSV (reversed text, broken Excel encoding) | M | M | Use the browser to render the PDF, not a JS PDF library; UTF-8 BOM on CSV; test on iPhone + Excel. |
| R13 | Local-only design leaks into domain code, making the future server move costly (CON-8) | M | H | Ports/adapters enforced by lint; sync-ready fields on every record (see §7); an in-memory adapter in tests proves storage independence. |

L = likelihood, I = impact (L/M/H). Estimates.

---

## 7. Evolution path to a server, multiple users and commercial use

The owner wants an **easy future move to an external server**, possibly for commercial use (CON-8). v1 stays local, but it is built so that the move means **adding adapters, not rewriting**:

| v1 design choice (low cost now) | Why it matters later |
|---|---|
| Domain + use cases talk only to repository **interfaces** | Swap the IndexedDB adapter for an HTTP/sync adapter |
| Client-generated **UUIDv7** IDs (not auto-increment) | Records created offline never collide with server IDs |
| `userId`, `createdAt`, `updatedAt`, `deletedAt` (soft delete) on every record; schema version per database and backup (DL-33) | Multi-tenant data, change tracking, sync conflict detection |
| Diary entries are append-friendly and self-contained (nutrient snapshot) | Simple, safe merging across devices |
| Backup format = versioned JSON validated by Zod | The same schema becomes the API contract and the migration path to the server |
| Hebrew/English i18n from day one | Commercial readiness for both markets |

What is deliberately **not** built now: server, authentication, accounts, payments, admin. These come with a dedicated requirements phase (A-9).

If a native app store presence is needed commercially, the same web code can be wrapped with **Capacitor**. That needs a cloud macOS build service or a Mac at that time.

1. **v1:** local-first, single device. Every record already carries `userId`, UUIDv7 IDs and `updatedAt`.
2. **v2 (multi-device, same user):** add a small sync service (e.g. a hosted Postgres behind an API) with **client-side encryption** of payloads, so the server stores ciphertext only. Conflict resolution is last-write-wins per record plus append-only diary entries. Needs authentication (passkeys/WebAuthn).
3. **v3 (multi-user / dietitian sharing):** server-side authorisation by `userId`, explicit sharing grants, audit log. The end-to-end encryption design must be revisited for sharing.

The domain layer and ports stay unchanged. Only adapters and new use cases are added.
