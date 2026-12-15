# Architecture

- **Status:** Draft v1 for owner review (Phase 3, 2026-12-14).
- **Inputs:** [REQUIREMENTS.md](REQUIREMENTS.md) v0.4, Phase 2 findings ([research/](research/)), ADRs [0002](adr/0002-local-first-pwa.md)–[0008](adr/).
- **Companion documents:** [DATA_MODEL.md](DATA_MODEL.md) · [THREAT_MODEL.md](THREAT_MODEL.md) · [TESTING.md](TESTING.md) · [DECISION_LOG.md](DECISION_LOG.md)

Diagrams use the C4 model (context → containers → components) in Mermaid, which renders on GitHub.

---

## 1. Goals that shape the architecture

| Goal | Source | Architectural answer |
|---|---|---|
| Works offline, data stays on the phone | CON-3, NFR-4, NFR-7 | Static PWA, service worker, IndexedDB; no runtime network calls with user data |
| History never changes | NFR-6, DIA-6 | Immutable plan versions and profile versions; nutrient snapshots in diary entries |
| No data loss | NFR-5, R1 | Every write is one committed transaction before the UI confirms it; encrypted backup early; `persist()` |
| Server later without a rewrite | CON-8, NFR-13 | Hexagonal layering (ports and adapters), UUIDv7 IDs, `userId` and soft delete on records |
| Hebrew-first | I18N-1…4 | RTL root, logical CSS, externalised strings, bidi isolation |
| Fast daily use | NFR-1…3 | Today screen loads only the day's data; heavy features (OCR, food dataset, charts) are lazy-loaded |

---

## 2. Level 1: System context

```mermaid
flowchart LR
  user([Owner on iPhone])
  dietitian([Dietitian])
  app[COOLCAL PWA<br/>runs entirely on the iPhone]
  host[(Cloudflare Workers static assets<br/>static files only)]
  files[(iOS Files / iCloud Drive)]
  share[[iOS share sheet<br/>WhatsApp, Mail]]

  dietitian -- "plan PDF (sent to the owner)" --> user
  user -- "logs food, water, workouts, measurements" --> app
  host -- "app code, food dataset, OCR models (HTTPS, no user data)" --> app
  app -- "encrypted backup / restore" --> files
  app -- "report PDF / CSV, started by the user" --> share
  share --> dietitian
```

There is no COOLCAL server. The only network traffic is downloading static files from the host. NFR-7 is enforced by CSP `connect-src 'self'` and checked by an E2E network test ([TESTING.md](TESTING.md)).

---

## 3. Level 2: Containers (inside the browser on the iPhone)

```mermaid
flowchart TB
  subgraph Safari["Home Screen web app (Safari engine)"]
    ui["UI + application core<br/>React, TypeScript<br/>(main thread)"]
    sw["Service worker<br/>precache app shell; cache-on-use for OCR files and dataset"]
    ocr["OCR worker<br/>tesseract.js, two-pass (ADR 0004)<br/>lazy-loaded"]
    idb[("IndexedDB<br/>user data (Dexie, ADR 0007)")]
    cache[("Cache Storage<br/>static files")]
  end
  host[(Cloudflare Workers static assets)]
  ui -- "reads/writes via repository adapters" --> idb
  ui -- "postMessage: page images → text lines" --> ocr
  sw -- "fetch, cache" --> host
  sw --- cache
  ui -- "fetch food dataset (via SW)" --> sw
```

| Container | Technology | Responsibility |
|---|---|---|
| UI + application core | React 19, TypeScript (strict), Vite build | Screens, use cases, domain logic; one JS bundle with lazy chunks |
| Service worker | vite-plugin-pwa (Workbox) | Offline app shell; update flow ("new version available, reload"); runtime cache for large files. Workbox stores clean copies of redirected responses (DL-25). |
| OCR worker | tesseract.js 7 in a Web Worker | Page image → recognised lines with boxes; second pass for leading numbers. Never touches storage. |
| IndexedDB | Dexie 4 | All user data, including stored PDF/page images (IMP-10) |
| Static host | Cloudflare Workers static assets (`wrangler.jsonc`, DL-47) + `_headers` | Serves files, security headers (CSP, HSTS). Receives no user data. |

---

## 4. Level 3: Components of the application core

### 4.1 Layers and the dependency rule

```mermaid
flowchart TB
  ui["ui/ — React screens and hooks"]
  app["application/ — use cases + ports (interfaces)"]
  domain["domain/ — pure TypeScript: rules and calculations"]
  adapters["adapters/ — Dexie, WebCrypto, OCR worker, dataset, platform"]
  root["main.tsx — composition root (wires adapters into ports)"]
  ui --> app
  ui -.->|"types only"| domain
  app --> domain
  adapters --> app
  adapters --> domain
  root --> ui
  root --> adapters
```

**Rule (lint-enforced, NFR-11):** `domain` imports nothing outside itself. `application` imports only `domain`. `ui` never imports `adapters`. Only `main.tsx` knows which adapters exist. In tests, an in-memory adapter set replaces Dexie. That proves the core is storage-independent (CON-8, R13).

### 4.2 Folder structure

```
src/
  domain/                 # no browser APIs, no I/O
    shared/               # Id (UUIDv7 type), DiaryDay, Instant, Result, errors
    units/                # Quantity, Amount, unit conversion (NUT-4, PRO-4)
    nutrition/            # NutrientId, NutrientValues, scaling, totals with "incomplete" (NUT-1…6, NUT-11)
    catalogue/            # Food, NutritionProfile, profile versioning (NUT-3, NUT-10), Hebrew search normalisation
    plan/                 # Plan, PlanVersion, DayTemplate, Meal, Component, Option, rules, diff (PLN-*)
    targets/              # TargetSet, target status, plan-derived ranges (PLN-8, DSH-3, DSH-6)
    diary/                # DiaryEntry, MealStatus, day/period summaries, adherence (CHK-*, DIA-*)
    planImport/           # OCR lines → draft PlanVersion; field confidence; validation (IMP-3…7, IMP-11, IMP-12)
    body/                 # Measurement, per-device trends, due banners (BOD-*)
    hydration/            # water and coffee (HYD-*, COF-*)
    workout/              # A/B program and days (WRK-*)
    backup/               # backup document schema (Zod), migrations (DAT-1, DAT-2)
    report/               # dietitian report model and CSV rows (DAT-3, DAT-7)
  application/
    ports/                # interfaces only (see 4.3)
    usecases/             # one file per use case (see 4.4)
    changes.ts            # ChangeBus: topics published after each committed use case
  adapters/
    persistence/dexie/    # Dexie schema, repositories, UnitOfWork, migrations
    persistence/memory/   # in-memory repositories for tests
    catalogue/            # bundled dataset loader + in-memory search index
    ocr/                  # OCR worker client + pdf-jpeg extractor (DL-21)
    crypto/               # WebCrypto: PBKDF2 + AES-GCM (ADR 0008)
    platform/             # clock, ID generator, storage.persist, share sheet, print, file picker
  ui/
    app/                  # shell, router, error boundary, update banner
    i18n/                 # he (default), en; formatters via Intl
    screens/              # Today, Plan editor, Import review, History, Body, Settings, Onboarding, Report
    components/           # buttons, lists, sheets, charts (in-house SVG)
    hooks/                # useQuery(topic, fn), useUseCase
  workers/
    ocr.worker.ts
  main.tsx                # composition root
tools/
  build-food-dataset.ts   # Tzameret (and USDA) → public/data/foods.v1.json (ADR 0005)
tests/
  fixtures/               # synthetic only (plans, images, backups)
  e2e/                    # Playwright (WebKit), he + en, offline
```

### 4.3 Ports (interfaces the core depends on)

| Port | Purpose | v1 adapter | Future adapter |
|---|---|---|---|
| `UnitOfWork` | Runs a use case's writes in **one transaction** (NFR-5) | Dexie `transaction('rw', …)` | Server sync outbox |
| `PlanRepository`, `DiaryRepository`, `FoodRepository`, `MeasurementRepository`, `HydrationRepository`, `WorkoutRepository`, `ProfileRepository`, `SettingsRepository`, `BlobRepository` | Persist aggregates; queries by diary day / range | Dexie | HTTP/sync |
| `ReferenceCatalogue` | Search the bundled food dataset (read-only) | JSON loaded on first search, in-memory index | Server search |
| `OcrEngine` | Images → lines (text + boxes) | tesseract.js worker | — |
| `PdfImageExtractor` | PDF bytes → page images | Byte scanner (DL-21) | pdf.js if needed |
| `BackupCrypto` | Encrypt/decrypt a backup with a passphrase | WebCrypto (ADR 0008) | — |
| `Clock`, `IdGenerator` | Current instant + time zone; UUIDv7 | Platform | Same |
| `StoragePersistence` | `persist()` / `persisted()` / estimate (DAT-6) | Platform | — |
| `Sharing` | Share a file, print the report | Web Share API, `window.print()` | — |

### 4.4 Main use cases

| Area | Use cases |
|---|---|
| Onboarding & profile | `completeOnboarding`, `updateProfile`, `changeGoal`, `updatePreferences` |
| Plans | `createPlan`, `duplicateVersion`, `editDraft`, `activateVersion(effectiveFrom)`, `archivePlan`, `reactivatePlan`, `diffVersions`, `setTargets` |
| Import | `startImport(pdf)`, `runOcr`, `buildDraft`, `confirmFoodMatch`, `activateImportedDraft` |
| Logging | `logOption` (check / uncheck), `logWithFraction`, `substitute`, `addUnplanned`, `skipMeal`, `logEatenOut`, `editEntry`, `deleteEntry`, `setDayNote`, `markDayFullyLogged` |
| Queries | `getToday(day)`, `getDayTotals`, `getTargetsStatus`, `getPeriodSummary`, `getAdherence` |
| Catalogue | `searchFoods`, `adoptReferenceFood`, `createLabelFood`, `editFoodProfile` |
| Body | `recordMeasurement`, `editMeasurement`, `getTrends`, `getDueBanners` |
| Water, coffee, workout | `addWater`, `removeWater` (after confirmation), `logCoffee`, `setWorkoutDay`, `defineProgram` |
| Data | `exportBackup`, `restoreBackup`, `exportCsv`, `buildDietitianReport`, `deleteAllData`, `requestPersistence` |

### 4.5 How the UI stays up to date (DSH-4, NFR-2)

Each use case publishes change topics (`diary`, `plan`, `food`, `body`, `water`, `workout`, `settings`) on the `ChangeBus`, but **only after its transaction commits**. The UI hook `useQuery(topics, query)` re-runs its query when one of its topics fires. This keeps the UI independent of Dexie (it doesn't use Dexie's `liveQuery`). It also matches how a future server sync would push changes. See DL-29.

---

## 5. Key flows

### 5.1 One-tap logging (CHK-2, NUT-4, NFR-5)

```mermaid
sequenceDiagram
  participant UI as Today screen
  participant UC as logOption (use case)
  participant D as domain
  participant UoW as UnitOfWork (Dexie)
  UI->>UC: logOption(day, mealKey, componentKey, optionKey)
  UC->>UoW: begin rw transaction
  UC->>UoW: load active PlanVersion for day, food profile
  UC->>D: resolve quantity → grams; scale nutrients → snapshot
  D-->>UC: DiaryEntry (with snapshot) or error (e.g. unquantified → ask amount, CHK-13)
  UC->>UoW: put entry; commit
  UC-->>UI: ok (the checkmark shows; tapping again reverses it)
  UC->>UI: ChangeBus "diary" → totals re-query (≤ 200 ms)
```

### 5.2 Plan import (IMP-*, ADR 0004)

1. The user picks a PDF. `PdfImageExtractor` returns the JPEG pages. If there are none: "unsupported, enter manually or use a screenshot".
2. `OcrEngine` (worker) runs pass 1 + pass 2 and returns lines with boxes.
3. `domain/planImport` parses the lines into a draft `PlanVersion`. It detects headings (lines ending in `:`), options (split on `/`), quantities and constraints, and ignores the logo/footer region. Every field gets `parsed` / `uncertain` / `missing`.
4. The draft opens as the menu it will be, with doubtful items marked and the page images below (DL-74). The user fixes fields and confirms food matches (remembered for next time, IMP-7).
5. `activateImportedDraft` checks that no field is `missing` (IMP-6) and activates it from the chosen date. The previous version stays for history.

### 5.3 Backup and restore (DAT-1, DAT-2, ADR 0008)

Export: read all stores in one read transaction → backup document (Zod-validated) → JSON → encrypt (AES-GCM, PBKDF2 key) → file → share sheet / Files.
Restore: file → decrypt → parse → Zod validate → migrate to the current version → **one** write transaction that replaces everything. Any failure means nothing is written (T7).

---

## 6. Cross-cutting concepts

| Concern | Approach |
|---|---|
| **Time** | Diary day = local date after subtracting the day-start hour (default 04:00, Q-9), computed **once at write time** and stored. Instants are stored in UTC plus the time-zone offset. Travel never moves past entries (US-13). Details in [DATA_MODEL.md §6](DATA_MODEL.md). |
| **IDs** | UUIDv7 generated on the device (in-house, ~20 lines, `crypto.getRandomValues`). |
| **Numbers** | Full precision is stored; rounding happens only when displaying (NUT-11). Units are canonical SI (PRO-4). |
| **Errors** | Domain functions return `Result<T, DomainError>`; adapters throw only on infrastructure failure. The UI shows translated messages with no data payloads (T13). |
| **Validation** | Zod at every boundary: backup restore, import draft, forms. |
| **i18n** | Small in-house message catalogue (`he`, `en`) with typed keys; `Intl` for numbers, dates and units; `<bdi>` for mixed content (I18N-3). |
| **Styling** | CSS modules with logical properties only (`margin-inline-start`); `dir` set at the root. |
| **Charts** | In-house SVG line/point charts (BOD-3, BOD-7). There are few points and the needs are simple, so no charting library. |
| **Migrations** | Dexie schema versions for stores and indexes; data migrations are pure domain functions shared with backup restore. |
| **Lazy loading** | OCR worker and models, the food dataset and the report screen are loaded on first use (NFR-16). |
| **Security headers** | `_headers` file; CSP in [THREAT_MODEL.md §5](THREAT_MODEL.md). |

---

## 7. Runtime dependencies (approved by the owner in Phase 5, 2026-12-14; tesseract.js arrives with the import feature)

| Package | Why | Size impact |
|---|---|---|
| react, react-dom | UI (FEASIBILITY §2) | ~45 KB gz |
| dexie | IndexedDB with transactions and migrations (ADR 0007) | ~30 KB gz |
| zod | Validation at boundaries | ~15 KB gz |
| tesseract.js | OCR, lazy-loaded (ADR 0004) | worker + ~7 MB models, only on import |
| wouter | Tiny router (~2 KB) instead of React Router | ~2 KB gz |

**Built in-house instead of adding a dependency:** UUIDv7, i18n catalogue, charts, Hebrew search normalisation, PDF image extraction, CSV writer. Each is small, well-specified and fully unit-tested (DL-30).

Dev dependencies (Vite, vite-plugin-pwa, TypeScript, Vitest, fake-indexeddb, Testing Library, fast-check, ESLint + boundaries and react-hooks plugins, Prettier) are listed in [TESTING.md](TESTING.md) and were approved in Phase 5. Playwright is added later, when the first end-to-end test is written.

---

## 8. Deployment view

Git push to `main` (protected) → GitHub Actions: lint, typecheck, unit + integration tests, build, E2E (WebKit), gitleaks, `npm audit` → deploy to Cloudflare Pages. Pull requests get preview URLs, which are tested on the iPhone for anything that touches the service worker or storage (DL-25 lesson). The food dataset is built by `tools/build-food-dataset.ts` and committed as a generated, versioned file. It is derived public data, not personal data.

---

## 9. Traceability: MVP requirements → components

Every `M` requirement maps to at least one component. Tests reference the same IDs ([TESTING.md](TESTING.md)).

| Requirements | Domain | Application (use cases) | UI / adapters |
|---|---|---|---|
| PRO-1, PRO-2, PRO-3, PRO-4 | `units`, `body`, profile in `shared` | `completeOnboarding`, `updateProfile`, `changeGoal` | Onboarding, Settings |
| IMP-1, IMP-2, IMP-8 | — | `startImport`, `runOcr` | `adapters/ocr` (extractor, worker) |
| IMP-3, IMP-4, IMP-6, IMP-11, IMP-12 | `planImport` | `buildDraft`, `activateImportedDraft` | Import review |
| IMP-5, IMP-7 | `planImport`, `catalogue` (search) | `confirmFoodMatch` | Import review (page image side by side) |
| PLN-1, PLN-2, PLN-5, PLN-6, PLN-9, PLN-15 | `plan` (incl. diff) | `createPlan`, `duplicateVersion`, `editDraft`, `archivePlan`, `reactivatePlan`, `diffVersions` | Plan editor |
| PLN-3, PLN-4 | `plan` (activation timeline) | `activateVersion` | Plan editor |
| PLN-8 | `targets` | `setTargets` | Plan editor → targets section |
| PLN-10, PLN-11, PLN-12, PLN-14 | `plan`, `units` | `editDraft` | Plan editor, Today |
| CHK-1…CHK-8, CHK-10, CHK-13, CHK-14 | `diary`, `nutrition`, `units` | `logEatenOut`, `logOption`, `logWithFraction`, `substitute`, `addUnplanned`, `skipMeal`, `editEntry`, `deleteEntry` | Today |
| CHK-11, NFR-4 | — | — | Service worker, IndexedDB |
| NUT-1…NUT-6, NUT-10, NUT-11 | `nutrition`, `catalogue`, `units` | `editFoodProfile`, logging use cases | Food editor |
| NUT-7 | `catalogue` | `createLabelFood` | Food editor |
| NUT-8 | `catalogue` (search) | `searchFoods`, `adoptReferenceFood` | `adapters/catalogue`, `tools/build-food-dataset` |
| DSH-1…DSH-6 | `nutrition`, `targets` | `getDayTotals`, `getTargetsStatus` | Today → dashboard |
| DIA-1, DIA-2, DIA-3, DIA-6 | `diary` (summaries) | `getPeriodSummary`, `editEntry` | History |
| BOD-1…BOD-7 | `body` | `recordMeasurement`, `editMeasurement`, `getTrends`, `getDueBanners` | Body screen, SVG charts |
| WRK-1…WRK-4 | `workout` | `defineProgram`, `setWorkoutDay` | Today, History |
| HYD-1…HYD-3, COF-1, COF-2 | `hydration`, `nutrition` | `addWater`, `logCoffee` | Today |
| DAT-1, DAT-2, DAT-5, NFR-15 | `backup` | `exportBackup`, `restoreBackup` | Settings, `adapters/crypto` |
| DAT-3, DAT-7 | `report` | `exportCsv`, `buildDietitianReport` | Report screen (print-to-PDF), `adapters/platform` (share) |
| DAT-4 | — | `deleteAllData` | Settings |
| DAT-6 | — | `requestPersistence` | Settings, first run |
| I18N-1…I18N-4 | — | — | `ui/i18n`, CSS logical properties |
| NFR-1, NFR-2, NFR-3 | — | `getToday`, ChangeBus | Today (lazy loading elsewhere) |
| NFR-5 | — | `UnitOfWork` in every write use case | Dexie adapter |
| NFR-6 | `diary` snapshots, immutable versions | — | regression test |
| NFR-7, NFR-8 | — | — | CSP, no network adapters |
| NFR-9 | — | — | Components (44 pt targets, labels) |
| NFR-11, NFR-12 | all of `domain` | — | ESLint boundaries, coverage gate |
| NFR-13, CON-8 | `shared` (userId, ids) | ports | adapters swappable |
| NFR-14 | — | — | Static hosting |
