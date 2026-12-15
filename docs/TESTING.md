# Testing Strategy

- **Status:** Draft v1 (Phase 3, 2026-12-14). Tooling is installed in Phase 5, with the owner's approval of each dev dependency.
- **Rule:** every test names the requirement IDs it covers (e.g. `it('CHK-7: skipped is not zero intake', …)`), so coverage can be traced from [REQUIREMENTS.md](REQUIREMENTS.md).
- **Fixtures are synthetic only** (AGENTS.md privacy rules). The real plan is never used in automated tests.

## 1. Test levels

| Level | Scope | Tool | Runs | Gate |
|---|---|---|---|---|
| Unit | `domain/*`: units, nutrient math, quantities, targets, plan rules and diff, import parser, trends, time rules, backup schema/migrations | Vitest (+ fast-check for property tests) | Every commit, CI | **≥ 90% line coverage on `domain`** (NFR-12) |
| Integration | Use cases against **both** the in-memory adapter and the Dexie adapter (on fake-indexeddb): transactions, undo, versioning, restore | Vitest + fake-indexeddb | CI | All pass; the same test suite runs against both adapters (CON-8 proof) |
| Component | Key UI pieces: logging row, meal status, target bar, RTL/LTR rendering | Vitest + Testing Library (jsdom) | CI | All pass |
| End-to-end | Real user flows in a built app, **WebKit** engine, in `he` and `en`, online and **offline** | Playwright | CI on PRs | All `M` user stories pass |
| OCR regression | Synthetic image-only plan fixtures → OCR (Node tesseract.js, two-pass) → parser → expected draft | Vitest (Node) | CI (slower job) | Fields match the expected draft exactly |
| On-device | Real iPhone checklist (§4) | Manual, on the PR preview URL | Before releases and for any SW/storage change | Checklist signed off |

## 2. What is tested where (user stories → tests)

| Story | Requirements | Main level | Key assertions |
|---|---|---|---|
| US-1 Onboarding | PRO-1, PRO-2, PRO-4 | Unit + E2E | Two measurement records created; 176 lb stored as 79.83 kg |
| US-2 Import | IMP-1…IMP-7, IMP-11, IMP-12 | OCR regression + E2E | Headings in order; `missing` blocks activation; **no value appears that isn't in the source** |
| US-3 Versioning | PLN-3, DIA-6, NFR-6 | Integration | 14 days of totals identical before and after a version change (deep-equal) |
| US-4 One-tap | CHK-2, CHK-7, NFR-3 | Unit + E2E | Tap counts; meal states; explicit vs automatic skip; empty day = no data, excluded from averages |
| US-4b Eaten out | CHK-14 | Unit + E2E | Checkbox only on enabled meals (default lunch); meal `eaten out`; no estimate → totals incomplete; estimate labelled; unticking restores |
| US-5 Partial/substitution | CHK-3, CHK-4 | Unit + E2E | ½ of 150 g = 75 g and linear nutrients; `substitution` flag |
| US-6 Trustworthy numbers | NUT-3…NUT-6 | Unit | `null` fibre → "≥ X (incomplete)"; ml with no density blocked; raw profiles hidden |
| US-7, US-7a Targets | PLN-8, DSH-3, DSH-6 | Unit + Component | Range/ideal status; source labels; `partial` flag |
| US-8 Water | HYD-1…HYD-3 | Unit + E2E | 8 × 250 ml = 2.00 L; "−" + confirm → 1.75 L; cancel changes nothing; "−" disabled at 0; both icon buttons have accessible labels |
| US-9 Coffee | COF-2 | Integration | One coffee + one linked entry; deleting cascades in the same transaction |
| US-10 Workouts | WRK-2, WRK-3 | Unit | Counts A/B/rest/no data |
| US-11 Measurements | BOD-1…BOD-4, BOD-7 | Unit + E2E | Due banners at 7/14 days; two separate series; "too few measurements" |
| US-12 Backup | DAT-1, DAT-2, NFR-15 | Integration + E2E | Encrypted export → wipe → restore is deep-equal; a wrong passphrase writes nothing |
| US-13 Day boundaries | Q-9 | Unit (property-based) | 00:30 → previous diary day; time-zone change never moves old entries; DST transitions |
| US-14 Dietitian report | DAT-7, DAT-3 | E2E + manual | Only the selected range; Hebrew RTL; CSV has a UTF-8 BOM |

## 3. Non-functional checks

| NFR | How |
|---|---|
| NFR-1 Today ≤ 1.5 s | Playwright trace on a CPU-throttled WebKit + manual iPhone timing |
| NFR-2 ≤ 100/200 ms | Component timing test with 1 year of synthetic data |
| NFR-4 Offline | The whole E2E suite has an offline project (`context.setOffline(true)` after the first load) |
| NFR-5 No data loss | Integration: kill a transaction halfway → no partial records |
| NFR-7 Privacy | **E2E network guard:** fail the test on any request that isn't a same-origin GET for a static file |
| NFR-8 CSP | E2E asserts the CSP header on the preview deploy; zero CSP violations in the console |
| NFR-9 Accessibility | axe-core in E2E (dev dependency) + VoiceOver manual pass |
| NFR-11 Layering | ESLint boundaries rule fails the build on a forbidden import |
| NFR-16 Bundle | Build step fails above 500 KB gzipped initial JS |

## 4. On-device checklist (iPhone, Home Screen app)

1. Install from the preview URL; open offline (airplane mode); log a day.
2. `persist()` shows granted in Settings (DAT-6).
3. Force-quit right after logging → the entry is still there (NFR-5).
4. Update flow: deploy a new version → the "update available" banner → reload → data intact.
5. Import the plan PDF from Files → OCR completes; the draft (shown as the menu, DL-74) usable one-handed.
6. Encrypted backup to Files → delete website data → restore → everything back (NFR-15).
7. Dietitian report → share sheet → PDF opens correctly in WhatsApp/Files; CSV in Excel.
8. Hebrew and English, Dynamic Type at 200%, VoiceOver labels.

## 5. Fixtures

| Fixture | How it is made |
|---|---|
| Synthetic plan images (image-only PDF + PNG) | Rendered from synthetic HTML (the Phase 2 approach), wrapped in a PDF with JPEG pages, with layouts like the real plan: headings, `/` alternatives, leading numbers, a logo and a footer |
| Expected drafts | Hand-written JSON next to each fixture |
| Food dataset sample | 50 synthetic or public-domain foods with known values |
| Backups | Generated by tests; one frozen v1 backup kept to test future migrations |

## 6. Proposed dev dependencies (approved in Phase 5)

vite, @vitejs/plugin-react, vite-plugin-pwa, typescript, vitest, @vitest/coverage-v8, fake-indexeddb, @testing-library/react, jsdom, @playwright/test, @axe-core/playwright, fast-check, eslint, typescript-eslint, eslint-plugin-boundaries, prettier.
