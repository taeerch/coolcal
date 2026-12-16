# Roadmap

Status: **Draft for review.** Phases follow the project brief. Each phase ends with a report: work done, decisions, files, tests and actual results, limitations, next steps.

| Phase | Goal | Key outputs | Exit criteria | Status |
|---|---|---|---|---|
| **1. Requirements** | Agree what to build | REQUIREMENTS, OPEN_QUESTIONS, FEASIBILITY, THREAT_MODEL (prelim), ROADMAP | Owner approves the MVP scope; blocking questions Q-1…Q-6 answered | **Done.** Approved by the owner on 2026-12-14. |
| **2. Feasibility spikes** | Retire the top technical risks **on the real iPhone** | Throwaway spikes (not merged): (a) IndexedDB vs SQLite-WASM/OPFS persistence + `storage.persist()` on iOS; (b) **on-device Hebrew OCR** (tesseract.js) on the real image-only plan, measuring field-level accuracy, speed on iPhone and model size; (c) Tzameret licence and format check; (d) build an offline food dataset and measure its size | Written findings; ADRs 0002–0005 moved from *Proposed* to *Accepted* | **In progress.** Nearly done: (b) OCR **GO**, 2.5 s on the iPhone ([findings](research/phase2-ocr.md), ADR 0004 accepted); (a) persist() granted, IndexedDB chosen ([findings](research/phase2-storage.md)); (c)+(d) done ([findings](research/phase2-food-data.md), ADR 0005 proposed). **Remaining:** day 3–4 and day 7 durability checks, data.gov.il terms. |
| **3. System design** | Design before code | ARCHITECTURE.md (C4 context/container/component), DATA_MODEL.md (ERD, constraints, versioning, time rules), finalised THREAT_MODEL, TESTING.md, ADRs | Owner reviews the data model; every MVP requirement traces to a component | **Done (2026-12-14).** [ARCHITECTURE](ARCHITECTURE.md) (incl. traceability), [DATA_MODEL](DATA_MODEL.md) (approved by the owner, with two additions: CHK-14, DL-38), [TESTING](TESTING.md), THREAT_MODEL updated, ADRs 0006–0008. |
| **4. UX/UI** | Fast mobile flows | User flows, low-fi wireframes for 5 screens, component inventory, accessibility checklist | Wireframe walk-through: an on-plan day logged in ≤ 15 taps | **Draft done (2026-12-14):** [UX.md](UX.md) + clickable prototype (6 screens). Walkthrough: **10 taps** with a ✓ checklist. Owner decisions: no "complete meal", charts left → right. Waiting for the owner's final look at the prototype. |
| **5. Project init** | Repeatable dev setup | Git repo (outside OneDrive), Vite + TS + PWA skeleton, lint/format/test, CI, gitleaks, `_headers`, deploy preview | CI green on an empty app; deploys to HTTPS; installs to the Home Screen | **Done (2026-12-14).** CI green (checks + full-history secret scan); deployed to https://coolcal.taeerc.workers.dev with all security headers; works offline; installed on the owner's iPhone. See [DEPLOYMENT](DEPLOYMENT.md). |
| **6. MVP build** | Incremental features (order below) | Working app | Each increment: tests pass, docs updated, CHANGELOG entry | **In progress.** Part 1 (domain core), part 2 (on-device storage, onboarding, settings) part 3 (encrypted backup/restore, delete-all, backup reminder) part 4 (plan model) and part 5 (PDF import, DL-65; the draft opens as the menu and is edited in place, DL-74; deleting drafts and plans, DL-73) and part 6, first slice (Today checklist, DL-75) done 2026-12-15; the iPhone share/restore check is pending (DL-61), and so is a first import of the real plan on the iPhone. Part 7, first slice (foods from a product label linked to plan items, per-portion limits, calories on Today; DL-82…DL-84) and second slice (the national food database bundled and searched offline, linked from the item editor; DL-86…DL-88) done 2026-12-15. Water on Today (HYD-1…HYD-3) moved up and done 2026-12-15 (DL-89). Foods outside the plan on Today (instead of an item, added to a meal, outside meals; CHK-4, CHK-5, DL-90) done 2026-12-15. Alternatives added from Today at the same calories, kept in the menu, and a picker per item (owner, PLN-16, CHK-16, DL-91) done 2026-12-15; matched by the kind of part, listed like the plan's own, the same picker for every item (DL-92) done 2026-12-16. Calories and macros at the top of Today with targets (DL-93) and one list per item with search (DL-94) done 2026-12-16. The product and amount for capped or unquantified options when logging (CHK-13, DL-95) and meals eaten by portion (owner, DL-96) done 2026-12-16. Remembered matches on import (IMP-7, DL-97) done 2026-12-16; a new PDF gives exactly its menu (owner, DL-99, reversing DL-98); alphabetical search results (DL-100); values filled in for earlier entries that had none (DL-101) done 2026-12-16. Part 8, first slice: History, a week or a month over logged days (DL-102) done 2026-12-16; menu changes left unsaved are said where she looks (DL-103), and the dietitian report, PDF through the browser's print and CSV (DAT-7, DAT-3, DL-104), done 2026-12-16. The same product for the same food in every meal (owner, DL-105) and part 9, first slice: body measurements (DL-106) done 2026-12-16. Measurement charts and the measurements in the dietitian report (BOD-3, BOD-6, DL-107), and workouts as a daily checkbox counted in History and the report (owner, DL-108), done 2026-12-16. History as a summary and calendar (owner, DL-109) and the report's PDF made on the device (DL-110) done 2026-12-16. Coffee (step 10, DL-111) and lists that scroll in a small window (owner, DL-112) done 2026-12-16. |
| **7. Verify & harden** | Prove quality | Test report, security review, on-device checklist, restore drill | All `M` acceptance criteria pass; no open High findings | Not started |
| **8. Deploy** | Daily use | Production deploy, installation on the iPhone, DEPLOYMENT.md with recovery steps | Two weeks of real use with no data issues | Not started |
| **9. Portfolio** | Present the work | Polished README, diagrams, synthetic screenshots, lessons learned | Repo scan shows no personal data | Not started |

## MVP implementation order (re-evaluated from the brief)

Changes from the suggested order, with reasons:
- **Backup moves from last to step 3.** iOS storage durability is risk R1. Real data must never exist without a way to back it up.
- **The nutrition catalogue moves before the checklist.** The checklist needs nutrient snapshots at log time. Building it without them would mean rewriting entries later.
- ~~PDF import stays late.~~ **Superseded (owner, 2026-12-15, DL-65): PDF import moves to step 5.** Getting the real plan from the PDF is the owner's main need; the OCR risk was retired in Phase 2 (ADR 0004). The import review screen is also the plan editor (PLN-1); since DL-74 it is the plan itself, shown as the menu.
- **The nutrition catalogue moves after the checklist (DL-65).** Entries logged before it have unknown nutrients (DL-50) and totals show "incomplete"; matching a food later can fill in the missing values without changing known ones.

1. Domain core: units, quantities, nutrient math, IDs, diary-day rules (pure TS, heavily unit-tested)
2. Persistence adapter + schema migrations + **Hebrew-first RTL app shell with English toggle** + profile/preferences/onboarding
3. **Backup/restore (encrypted) + delete-all + persistent-storage request**
4. Plan model: plan versions, day templates, meals, components, options, quantities as written; draft → final validation; activation timeline (PLN-3, PLN-4, PLN-10…PLN-14)
5. **PDF import:** JPEG page extraction, on-device two-pass OCR (tesseract.js, lazy-loaded), parser into a draft, review screen next to the page image that is also the plan editor, activation (IMP-1…IMP-12, PLN-1, PLN-2)
6. Today checklist + daily dashboard (nutrients "incomplete" until step 7)
7. Food catalogue: bundled dataset build script, search, manual label entry, profile versioning, food matching in review (IMP-7), filling missing nutrients of earlier entries
8. Diary history + daily, weekly and monthly summaries + **share-with-dietitian report (PDF/CSV)**
9. Body measurements (weekly home scale, bi-weekly seca + waist, per-device trends) + export
10. ~~Water &~~ coffee. **Water moved up (owner, 2026-12-15, DL-89): built right after the food database, before the rest of step 7.** Coffee done 2026-12-16 (DL-111).
11. Workout A/B adherence. **A first, simpler form built with step 9 (owner, DL-108): one "there was a workout" checkbox a day, counted in History and the report.** Then "workout A" / "workout B" buttons, counted apart (owner, DL-114, 2026-12-16).
12. Polish and accessibility pass

*Measurements moved up (was 10th) because the owner wants bi-weekly tracking from the start, and a measurement history can't be recreated after the fact.*

## Post-MVP backlog (prioritised; not approved for implementation)

| Rank | Feature | Value | Complexity | Security impact | Depends on |
|---|---|---|---|---|---|
| 1 | Body-composition tracking from seca reports (if not in MVP, Q-22) | Medium | L | None | Measurements |
| 2 | Favourite foods / repeat yesterday's meal | High | L | None | Diary |
| 3 | Adherence analytics + weekly report | High | M | None | Diary |
| 4 | Reminders (Web Push, home-screen PWA iOS 16.4+) | Medium | M | Low (push needs a server; can be skipped with local-only patterns) | — |
| 5 | Barcode scanning (camera + Open Food Facts) | Medium | M | Medium (network lookups reveal products) | Catalogue |
| 6 | Raw/dry food weights with conversion to cooked | Medium | M | None | `state` field (already in schema) |
| 7 | Recipes with computed nutrition | Medium | M | None | Catalogue |
| 8 | Advanced workout logging | Medium | M | None | Workout schema |
| 9 | Grocery list / meal prep | Low–Med | M | None | Plans |
| 10 | AI-assisted PDF extraction | Depends on parser accuracy | M | **High** (data leaves device) | Q-6 |
| 11 | Encrypted multi-device sync | Medium | **H** | **High** (backend, auth) | Architecture v2 |
| 12 | Apple Health | Medium | **Not possible in a PWA** → requires native | — | Native app |
| 13 | Multi-user / dietitian collaboration | Low for personal use | **H** | **High** | Sync |
