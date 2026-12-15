# Changelog

Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow [SemVer](https://semver.org/) once code exists.

## [Unreleased]
### Changed
- Default water glass is now 250 ml instead of 150 ml (owner, HYD-1, DL-48).
- Quantities keep the plan's unit ("2 slices"), with grams in parentheses only when known; the gram weight is optional and an unknown weight makes totals incomplete instead of blocking (owner, CHK-8, NUT-4, DL-51). Example of changing an amount while logging added to CHK-3.
- − / + next to every quantified item for small deviations (10 g / 10 ml or 1 unit); ranges show − / + instead of a checkbox and log the lower number first (owner, CHK-2, CHK-15, Q-26, DL-52, DL-54).
- Owner review of the prototype: Today is a ✓ checklist with no "complete meal" action (CHK-6, DL-40); charts run left → right (DL-39); water glass 150 ml shown as an icon (HYD-1); "eaten out" is a checkbox next to lunch only (CHK-14); no global undo, water "−" with confirmation (CHK-10, HYD-2, DL-42).

### Added
- Phase 6, part 1 (domain core): UUIDv7 IDs, instants, quantities as written (exact / range / at least / up to), unit conversion without guessing (NUT-4), metric/imperial display (PRO-4), nutrient scaling and totals with "incomplete" (NUT-6), display rounding (NUT-11), week and month helpers; property tests across Israeli and UK DST changes. DL-49, DL-50.
- Phase 5 project skeleton: Vite + React 19 + TypeScript (strict) PWA hosted as Cloudflare Workers static assets (DL-47, [DEPLOYMENT](docs/DEPLOYMENT.md)); deployed, offline-capable and installed on the owner's iPhone with an update prompt, Hebrew RTL / English i18n catalogue, four placeholder tabs, `_headers` (CSP, HSTS), icons; diary-day rule in the domain with tests (US-13); ESLint with lint-enforced layers (ADR 0006), Prettier, Vitest with coverage, bundle-size check; GitHub Actions CI with SHA-pinned actions and gitleaks. DL-43…DL-46.
- Phase 4 UX draft: UX.md (navigation, flows, ≤ 15-tap walkthrough: 10 or 3 taps, component inventory, accessibility checklist) and a clickable 6-screen prototype with synthetic data; DL-39…DL-41.
- Owner's data-model review: targets in plan versions, 04:00 day start, unmarked meal in a logged day = skipped (automatic, 0) while an empty day = no data (DL-38), new "eaten out" action (CHK-14, DL-37).
- Phase 3 design drafts: ARCHITECTURE.md (C4, layers, ports, flows, traceability of every MVP requirement), DATA_MODEL.md (entities, quantities, versioning, time rules, IndexedDB mapping, backup format), TESTING.md, updated THREAT_MODEL (exact CSP, STRIDE), ADRs 0006 (hexagonal), 0007 (Dexie), 0008 (backup encryption); decision log DL-27…DL-36.
- Phase 2 started: [DECISION_LOG.md](docs/DECISION_LOG.md) (problem → options → decision → why, DL-1…DL-19); Tzameret licence/format and dataset-size findings. Owner answers: manual kcal/macro targets with ideal value + acceptable range (PLN-8, DSH-3), plans revised about every two weeks (PLN-15), body-fat and muscle mass optional (BOD-8). Phase 1 approved.
- Phase 2 OCR spike: real-plan numbers 37/37 correct with a two-pass OCR fix for lost leading digits (DL-20); PDF page images extracted without a PDF library (DL-21); iPhone spike page built (git-ignored `spikes/`); fixed a service-worker bug with Cloudflare redirects that made pages fail in Safari (DL-25). Q-23: the Friday template applies to Friday only.
- iPhone spike results: OCR of the whole plan in 2.5 s with the same results as the PC → ADR 0004 (accepted); `persist()` granted, IndexedDB and SQLite both fast → IndexedDB kept. ADR 0005 (Tzameret, proposed).
- Sample plan analysis (structure only, no personal content): the plan is an image-only PDF, so OCR moves into the MVP; day variants, optional meals, quantity kinds and composite options added to the requirements. Measurements: waist at navel, weekly home scale + bi-weekly seca, per-device trends. AGENTS.md/CLAUDE.md added for continuity between agent sessions.
- Incorporated owner answers (2026-12-14): Hebrew-first UI (ADR 0003), cooked-weight-only MVP, bi-weekly measurements, share-with-dietitian report, server-ready design constraint (CON-8). Project moved out of OneDrive.
- Phase 1 documentation: SRS, open questions, feasibility and risk assessment, preliminary threat model, roadmap, ADR 0001 (accepted) and ADR 0002 (proposed).
