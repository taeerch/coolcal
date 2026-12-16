# Decision Log: Problems, Dilemmas and Solutions

**Purpose:** one place that explains *why* COOLCAL is built the way it is. Every problem, open question or dilemma met during development gets an entry: what the problem was, which options existed, what was chosen, and why. This is the document to read before explaining the project (e.g. in an interview or a portfolio review).

**How it relates to other docs:** ADRs in [adr/](adr/) hold the formal record of major architecture decisions. This log is broader and more conversational. It also covers small product and implementation dilemmas. When an entry has an ADR, it links to it.

**Rules (see AGENTS.md):** add an entry whenever a problem or dilemma appears, even before it is solved (status *Open*). Never delete entries. If a decision changes, mark the old one *Superseded* and add a new entry. No personal data: describe the plan with synthetic examples only.

**Entry format:** Problem · Options · Decision · Why · Trade-off · Status · Links. "In one sentence" is the short version to use when explaining it.

| ID | Topic | Category | Status |
|---|---|---|---|
| [DL-1](#dl-1) | Native app or web app on an iPhone without a Mac | Architecture | Decided (spike pending) |
| [DL-2](#dl-2) | The dietitian's PDF has no text (image-only) | Product / technical | Decided: **GO** for OCR import |
| [DL-3](#dl-3) | Where the PDF is read: on the phone or in the cloud (AI) | Privacy / architecture | Decided |
| [DL-4](#dl-4) | iPhone may delete the app's data | Data durability | Decided; multi-day check pending |
| [DL-5](#dl-5) | When to build backup | Planning | Decided |
| [DL-6](#dl-6) | Where nutrition values come from | Data | Decided, partly verified |
| [DL-7](#dl-7) | Raw vs cooked weights | Domain correctness | Decided |
| [DL-8](#dl-8) | The plan has no written calorie/macro targets | Product | Decided |
| [DL-9](#dl-9) | "As much as you like", "a portion", "2–3": quantities that are not numbers | Domain modelling | Decided |
| [DL-10](#dl-10) | History must not change when food data or the plan changes | Data integrity | Decided |
| [DL-11](#dl-11) | The plan changes often (about every two weeks) | Product / data model | Decided |
| [DL-12](#dl-12) | Hebrew right-to-left UI and a Hebrew PDF report | UI / implementation | Decided |
| [DL-13](#dl-13) | Hosting and security headers | Infrastructure / security | Decided |
| [DL-14](#dl-14) | Local-only today, server and commercial use tomorrow | Architecture | Decided |
| [DL-15](#dl-15) | Two scales that disagree | Domain / UX | Decided |
| [DL-16](#dl-16) | Body-fat and muscle mass | Scope | Decided (optional) |
| [DL-17](#dl-17) | A public repository built from private health data | Privacy / process | Decided |
| [DL-18](#dl-18) | The project folder was inside OneDrive | Tooling | Resolved |
| [DL-19](#dl-19) | Testing a PWA on a real iPhone from a Windows PC | Process | Decided (owner approved) |
| [DL-20](#dl-20) | OCR drops the leading digits of a line ("180 g" → "0 g") | Implementation | Solved (PC + iPhone) |
| [DL-21](#dl-21) | Reading the PDF without a PDF library | Implementation / dependencies | Decided |
| [DL-22](#dl-22) | OCR download size: is the English model needed? | Performance | Decided |
| [DL-23](#dl-23) | OCR confidence doesn't reveal errors | Product / quality | Decided |
| [DL-24](#dl-24) | Throwaway spikes vs production code | Process | Decided |
| [DL-25](#dl-25) | "Safari can't open the page" after deploying | Bug / infrastructure | Fixed, verified on the iPhone |
| [DL-26](#dl-26) | 7 MB of OCR files on the phone | Performance / UX | Decided (owner may change) |
| [DL-27](#dl-27) | Plan structure: one document or many tables | Data model | Decided |
| [DL-28](#dl-28) | Using a food from the bundled dataset | Data model | Decided |
| [DL-29](#dl-29) | How the screen learns that data changed | Architecture | Decided |
| [DL-30](#dl-30) | Build small things in-house or add libraries | Dependencies | Decided |
| [DL-31](#dl-31) | Comparing plan versions ("what changed?") | Data model | Decided |
| [DL-32](#dl-32) | Where targets live | Data model | Decided (owner approved) |
| [DL-33](#dl-33) | Schema version per record or per database | Data model | Decided |
| [DL-34](#dl-34) | Backup encryption: PBKDF2 or Argon2 | Security | Decided |
| [DL-35](#dl-35) | Meal states: stored or computed | Domain | Decided (refined by DL-38) |
| [DL-36](#dl-36) | Which day an entry belongs to | Domain / time | Decided (owner approved) |
| [DL-37](#dl-37) | Eating out at a restaurant | Product | Decided |
| [DL-38](#dl-38) | An unmarked meal: skipped (0) or unknown? | Product / data correctness | Decided (owner) |
| [DL-39](#dl-39) | Which way time flows in charts in a Hebrew UI | UX / i18n | Decided (owner) |
| [DL-40](#dl-40) | "Complete meal": confirmation dialog, undo, or not at all | UX | Decided (owner) |
| [DL-41](#dl-41) | Wireframes: drawings, a document, or a clickable prototype | Process | Decided |
| [DL-42](#dl-42) | Undo: a global button, or reversing each action in place | UX | Decided (owner) |
| [DL-43](#dl-43) | npm audit: moderate findings in build-time tools | Security / dependencies | Decided |
| [DL-44](#dl-44) | Fonts: the prototype's Rubik, or the phone's own fonts | UX / privacy | Decided |
| [DL-45](#dl-45) | Which GitHub identity publishes the code | Privacy / process | Decided (owner) |
| [DL-46](#dl-46) | Secret scanning in CI | Security | Decided (revised after the first run) |
| [DL-47](#dl-47) | Hosting: Cloudflare Pages or Cloudflare Workers | Deployment | Decided and verified |
| [DL-48](#dl-48) | Water glass size: 150 ml or 250 ml | Product | Decided (owner) |
| [DL-49](#dl-49) | Expected failures: exceptions or result values | Implementation | Decided |
| [DL-50](#dl-50) | A nutrient that is absent from a record | Domain | Decided |
| [DL-51](#dl-51) | "2 slices": keep the unit or convert to grams | Product / domain | Decided (owner) |
| [DL-52](#dl-52) | Default amount when a range is checked | Product | Decided (owner) |
| [DL-53](#dl-53) | All test files failed at once (Vitest module cache with coverage) | Tooling | First cause solved; a second trigger is open |
| [DL-54](#dl-54) | Small deviations: a sheet, or − / + on the row | UX | Decided (owner) |
| [DL-55](#dl-55) | Database schema: all stores now, or one feature at a time | Data / storage | Decided |
| [DL-56](#dl-56) | Testing use cases without a browser database | Testing / architecture | Decided |
| [DL-57](#dl-57) | A flaky UI test: a real race, first misdiagnosed | Testing / i18n | Solved |
| [DL-58](#dl-58) | Hebrew sentences with English units or numbers inside | i18n | Decided |
| [DL-59](#dl-59) | First-load size doubled (70 → 130 KB) | Performance | Accepted |
| [DL-60](#dl-60) | Plan files (PDF, page images) are not in the backup yet | Data / backup | Decided (temporary) |
| [DL-61](#dl-61) | iPhone opens the share sheet only right after a tap | Platform / UX | Decided; iPhone check pending |
| [DL-62](#dl-62) | A backup file is untrusted input | Security | Decided |
| [DL-63](#dl-63) | What "delete all data" deletes | Data / privacy | Decided |
| [DL-64](#dl-64) | Screenshots of an old version (a leftover test browser) | Tooling / process | Solved |
| [DL-65](#dl-65) | PDF import moves from last to right after backup | Planning / product | Decided (owner priority) |
| [DL-66](#dl-66) | Where the OCR engine and language data come from | Security / supply chain | Decided |
| [DL-67](#dl-67) | Page images are kept with the draft, on the device only | Data / UX | Decided |
| [DL-68](#dl-68) | Lines the import left out are shown, but not stored | UX / data | Decided |
| [DL-69](#dl-69) | Editing a plan that is already in force | Data model | Decided |
| [DL-70](#dl-70) | OCR text is untrusted input | Security | Decided |
| [DL-71](#dl-71) | Transactions could close before the use case finished (Dexie) | Implementation | Solved |
| [DL-72](#dl-72) | An amount from the wrong alternative was copied to an item without one | Import / parsing | Fixed |
| [DL-73](#dl-73) | Deleting drafts and plans | Data / product | Decided (owner) |
| [DL-74](#dl-74) | After import: a review screen, or straight to the menu | UX / product | Decided (owner) |
| [DL-75](#dl-75) | What the first Today checklist does, and what waits for the food catalogue | Scope / UX | Decided |
| [DL-76](#dl-76) | When a logged amount counts as a change from the plan | UX | Decided (owner) |
| [DL-77](#dl-77) | A generic item explained by a list footnote ("cooked legumes = …") | Import / product | Decided (owner) |
| [DL-78](#dl-78) | Fixing the same item twice: the regular day and Friday | UX | Decided (owner) |
| [DL-79](#dl-79) | "Cottage + vegetables": one portion, or a portion plus an item | Import / product | Decided (owner) |
| [DL-80](#dl-80) | How a refused activation says what is wrong | UX | Decided (owner) |
| [DL-81](#dl-81) | "Choose one" after the portion is logged: swap, block, or extra | UX / product | Decided (owner) |
| [DL-82](#dl-82) | Products from a label: the first slice of the food catalogue | Product / data model | Decided (owner) |
| [DL-83](#dl-83) | Per-portion limits: checked, and "preferably" is not a rule | Product / UX | Decided (owner) |
| [DL-84](#dl-84) | Amounts the import got wrong, and typing an amount by hand | Import / UX | Decided (owner) |
| [DL-85](#dl-85) | OCR misreads in a small-print footnote | Import / OCR | Open |
| [DL-86](#dl-86) | Shipping the national food database: a committed snapshot | Data / build | Decided |
| [DL-87](#dl-87) | Weights before cooking in search: last and warned, not hidden | Product / data | Decided |
| [DL-88](#dl-88) | "A slice" when the database only knows thin, medium and thick slices | Data / UX | Decided |
| [DL-89](#dl-89) | Water moved up, and what "−" removes | Product / roadmap | Decided (owner) |
| [DL-90](#dl-90) | Foods outside the plan on Today: instead, added, outside meals | Product / data model | Decided |
| [DL-91](#dl-91) | Growing the menu from Today: alternatives per item, of the same calories, and a picker | Product / data model / UX | Decided (owner) |
| [DL-92](#dl-92) | An alternative matched by the kind of part (carb, protein …), listed like the plan's own, the same picker for every item | Product / UX | Decided (owner) |
| [DL-93](#dl-93) | Calories and macros at the top of Today, with targets as a number or a range | Product / data model | Decided (owner) |
| [DL-94](#dl-94) | One list for every item, with a search that finds the item's options first and adds new ones | UX | Decided (owner) |
| [DL-95](#dl-95) | The product and amount of "a portion of" and "up to N kcal" items | Product / UX | Decided |
| [DL-96](#dl-96) | A meal eaten by portion, with no calorie counting | Product / data model | Decided (owner) |
| [DL-97](#dl-97) | Remembered food matches: read from earlier plans, not a store of their own | Architecture / import | Decided |
| [DL-98](#dl-98) | A new plan keeps what was added on Today: alternatives, meals by portion, products of a portion | Product / import | Reversed (DL-99) |
| [DL-99](#dl-99) | A new PDF gives exactly its own menu | Product / import | Decided (owner) |
| [DL-100](#dl-100) | Food search results in alphabetical order | UX | Decided (owner) |
| [DL-101](#dl-101) | Values for earlier entries that had none | Product / data | Decided (owner) |
| [DL-102](#dl-102) | History, first slice: a week or a month, averages over logged days, days on target | Product / UX | Decided |
| [DL-103](#dl-103) | Menu changes that are not in force yet are said on Today and the plan screen, with the save at hand | UX / bug | Decided |
| [DL-104](#dl-104) | The dietitian report: a range of days, printed to PDF by the browser, and the same rows as CSV | Product / platform | Decided; iPhone print check pending |
| [DL-105](#dl-105) | The same food in several meals: one product, entered once, each item with its own amount | Product / UX | Decided |
| [DL-106](#dl-106) | Body measurements, first slice: sessions, per-device series, reminders that start with the first measurement | Product | Decided |
| [DL-107](#dl-107) | Measurement charts drawn by the app, and the measurements in the dietitian report | Product / architecture | Decided |
| [DL-108](#dl-108) | Workouts as one checkbox a day, counted in History and the report | Product | Decided |
| [DL-109](#dl-109) | History without a long list of days: the summary, a small calendar and a date field | Product / UX | Decided |
| [DL-110](#dl-110) | The report's PDF is drawn on the device and shared as a file, not printed; the report is not shown in full on the screen | Product / platform | Decided; iPhone check pending |
| [DL-111](#dl-111) | Coffee: types she sets up, one tap a cup, and what goes in it counted as one linked entry | Product | Decided |
| [DL-112](#dl-112) | Lists that open show about three rows and scroll in a small window | UX | Decided |
| [DL-113](#dl-113) | An item eaten with another meal: moved for the day by dragging its handle or from a list, never in the plan | Product / UX | Decided |
| [DL-114](#dl-114) | Workout A and workout B instead of one "there was a workout" checkbox | Product | Decided |
| [DL-115](#dl-115) | Each nutrient its own colour in the calories and macros card | UX | Decided |

---

<a id="dl-1"></a>
## DL-1 Native app or web app on an iPhone without a Mac
- **Problem:** the app must run on an iPhone, but development happens on Windows and there is no Mac.
- **Options:** native Swift (needs a Mac; free signing expires every 7 days, or $99/yr); React Native/Flutter (iOS builds still need a Mac or a paid build service); cloud web app (needs a server holding health data); **local-first PWA** installed from Safari.
- **Decision:** local-first PWA with no backend.
- **Why:** the only option that works from Windows at $0 per year, works offline, and keeps health data on the phone.
- **Trade-off:** no Apple Health, and storage durability depends on the browser (see DL-4).
- **In one sentence:** "No Mac and no budget for signing, so I built an installable offline web app and treated data durability as a first-class feature."
- **Status:** decided; final acceptance after the Phase 2 storage spike. **Links:** [ADR 0002](adr/0002-local-first-pwa.md), [FEASIBILITY §1](FEASIBILITY.md).

<a id="dl-2"></a>
## DL-2 The dietitian's PDF has no text (image-only)
- **Problem:** importing the plan from PDF was a core idea. Analysis showed the real PDF is a picture of each page: no text layer, so normal PDF text extraction returns nothing.
- **Options:** (a) on-device OCR (tesseract.js, Hebrew model); (b) cloud OCR or AI (better accuracy, but data leaves the phone, see DL-3); (c) manual entry only; (d) ask the dietitian for a text PDF (not under our control).
- **Decision:** the **plan editor is the product, import only pre-fills it.** Build manual entry first. Then OCR on the device → a line parser (meal headings ending in `:`, options separated by `/`, quantities) → a draft with "uncertain" flags → review next to the page image.
- **Why:** the plan is short (~2 pages) and every value must be checked by the user anyway. Even perfect OCR would not remove the review step, so the review/edit screen has to be excellent regardless.
- **Trade-off:** OCR adds a few MB of model files and seconds of processing. If accuracy is poor, import is dropped and the fallback is "manual editor with the PDF image shown alongside".
- **Go/no-go rule:** OCR import is built only if Phase 2 shows that import + corrections is clearly faster than typing.
- **In one sentence:** "The PDF turned out to be an image, so I designed the editor as the core and made OCR an optional accelerator, with a measured go/no-go."
- **Phase 2 result (2026-12-14):** every number in the plan read correctly (with the DL-20 fix), and the whole plan takes **2.5 s on the owner's iPhone**. Go.
- **Status:** decided: **GO**. **Links:** [ADR 0004](adr/0004-on-device-two-pass-ocr-import.md), [research/phase2-ocr.md](research/phase2-ocr.md), [research/plan-pdf-analysis.md](research/plan-pdf-analysis.md), IMP-8…IMP-12.

<a id="dl-3"></a>
## DL-3 Where the PDF is read: on the phone or in the cloud (AI)
- **Problem:** an LLM would probably read varied plan layouts best, but the plan is personal health data.
- **Options:** on-device OCR only; cloud AI opt-in; cloud AI by default.
- **Decision:** on-device only in v1. AI extraction stays in the backlog as an explicit opt-in.
- **Why:** owner decision: no external data transfer (Q-6). A cloud call would also need an API key (so a backend) and would treat the document as untrusted input (prompt injection).
- **In one sentence:** "Privacy beat convenience: nothing leaves the phone unless the user explicitly opts in later."
- **Status:** decided. **Links:** Q-6, [THREAT_MODEL.md](THREAT_MODEL.md).

<a id="dl-4"></a>
## DL-4 iPhone may delete the app's data
- **Problem:** browser storage on iOS is "best effort". Data can be lost (e.g. clearing website data, removing the Home Screen app, storage pressure).
- **Options:** IndexedDB (most proven on Safari) vs SQLite-WASM on OPFS (real SQL, but newer on iOS); plus `navigator.storage.persist()`.
- **Decision:** IndexedDB behind a repository interface; request persistent storage; make backup an early feature (DL-5).
- **Why:** the safest technology today, and the interface means it can be swapped later.
- **In one sentence:** "I couldn't guarantee the browser keeps data, so I designed for loss: persistent-storage request, encrypted backups, and a tested restore."
- **Phase 2 result on the iPhone (2026-12-14):** as a Home Screen app, `persist()` was **granted** (it starts as not persisted, so the app must ask). Both IndexedDB and SQLite work and are fast (1,000 rows in 77 ms vs 51 ms; the difference isn't noticeable). IndexedDB stays: no extra 0.9 MB file, no worker, longest track record. Persistence doesn't protect against the user deleting the app, so backup stays early.
- **Status:** decided; the multi-day survival check (day 3–4, day 7) is pending. **Links:** [research/phase2-storage.md](research/phase2-storage.md), risk R1, DAT-1…DAT-6.

<a id="dl-5"></a>
## DL-5 When to build backup
- **Problem:** the suggested build order put backup last.
- **Decision:** move it to step 3, right after persistence.
- **Why:** real data must never exist without a way to save it (DL-4).
- **In one sentence:** "Backup before features, because lost history can't be recreated."
- **Status:** decided. **Links:** [ROADMAP.md](ROADMAP.md).

<a id="dl-6"></a>
## DL-6 Where nutrition values come from
- **Problem:** the app needs calories and macros for Israeli foods, offline, without revealing what the user eats.
- **Options:** live API calls (USDA, Open Food Facts) vs a **bundled offline dataset**; USDA (English, US foods, public domain) vs **Tzameret**, the Israeli Ministry of Health national nutrition database (Hebrew names, local foods).
- **Decision:** bundle a pruned offline snapshot. Tzameret is the primary source and USDA is secondary; manual label entry for branded products.
- **Why:** offline search, no third party sees food searches, no API key in the app.
- **Formal record:** [ADR 0005](adr/0005-bundled-tzameret-food-data.md) (proposed).
- **Verified on 2026-12-14** (spike c/d, details in [research/phase2-food-data.md](research/phase2-food-data.md)): Tzameret is published on data.gov.il by the Ministry of Health with licence "Other (Open)"; 4,624 foods with Hebrew and English names; a pruned file with 5 nutrients is ~1.2 MB (~0.2 MB gzipped).
- **Verified on 2026-12-15:** the data.gov.il terms of use (https://data.gov.il/terms-of-use) allow commercial use, copying, redistribution in any medium and derived works; the source must be credited; no state endorsement may be implied; the data comes "as is". The dataset gives no separate licence text. Built in DL-86.
- **In one sentence:** "I ship the Israeli national food database inside the app, so search is offline and private."
- **Status:** decided and verified (2026-12-15). **Links:** NUT-1…NUT-8, Q-10, risk R5, DL-86.

<a id="dl-7"></a>
## DL-7 Raw vs cooked weights
- **Problem:** the plan gives grams *after cooking*. Raw and cooked values differ 2–3× for grains, so a wrong match gives badly wrong numbers.
- **Decision:** cooked weights only in the MVP. Every food profile has a required `state` field and the matcher never offers a raw profile for a cooked prescription.
- **In one sentence:** "A silent 3× error is worse than a missing feature, so the state of the food is a required, checked field."
- **Status:** decided. **Links:** NUT-5, risk R4.

<a id="dl-8"></a>
## DL-8 The plan has no written calorie/macro targets
- **Problem:** the dashboard needs targets, but the PDF doesn't state them. The dietitian gives targets separately, and some are a range rather than one number (e.g. an ideal value plus an acceptable range).
- **Options:** compute targets from the plan only; manual targets only; **manual targets with plan-derived fallback**.
- **Decision:** the user can enter targets for kcal, protein, carbohydrate, fat (and fibre). Each target can have an ideal value and/or an acceptable range. Where no target exists, the plan-derived range is shown. Every target is labelled with its source.
- **Why:** real dietitian guidance is often "around X, acceptable between Y and Z". A single number would be false precision.
- **In one sentence:** "Targets are ranges with a labelled source, because that's how a dietitian actually prescribes them."
- **Status:** decided (owner answer to Q-7). **Links:** PLN-8, DSH-3, DSH-6.

<a id="dl-9"></a>
## DL-9 Quantities that are not numbers
- **Problem:** plans say "2–3", "at least 2", "as much as you like", "a portion of fish".
- **Decision:** quantity is a typed value with several kinds (exact, count, household unit, range, minimum, unlimited, unquantified). Nothing is converted to a number the dietitian didn't write. Totals that depend on an unquantified item are labelled "partial".
- **In one sentence:** "The data model stores what the dietitian wrote, not a guess."
- **Status:** decided. **Links:** PLN-12, DSH-6.

<a id="dl-10"></a>
## DL-10 History must not change when food data or the plan changes
- **Problem:** if a food's values are corrected, or the plan changes, old diary days must not silently change.
- **Decision:** each diary entry stores a **snapshot** of the nutrients at logging time. Plan versions are immutable once used; edits create a new version with an effective date.
- **In one sentence:** "History is append-only and self-contained, like a ledger."
- **Status:** decided. **Links:** PLN-3, PLN-9, NUT-3.

<a id="dl-11"></a>
## DL-11 The plan changes often
- **Problem:** the plan is dynamic and may be revised about every two weeks, depending on progress and goals (Q-24).
- **Decision:** fast "duplicate the active version and edit" with a visible diff from the previous version; versions take effect from a chosen date. Frequent changes also increase the value of OCR import (DL-2).
- **In one sentence:** "Plans are versioned like code: copy, change, see the diff, activate from a date."
- **Status:** decided. **Links:** PLN-3, PLN-15.

<a id="dl-12"></a>
## DL-12 Hebrew right-to-left UI and a Hebrew PDF report
- **Problem:** the UI is Hebrew-first; the dietitian report must be a PDF. JavaScript PDF libraries handle Hebrew shaping and right-to-left text poorly.
- **Decision:** `dir="rtl"` and logical CSS from day one, English switchable. The report is an HTML page printed to PDF by the browser (iOS share sheet). CSV gets a UTF-8 BOM so Excel shows Hebrew correctly.
- **In one sentence:** "Let the browser, which already renders Hebrew perfectly, make the PDF."
- **Status:** decided. **Links:** [ADR 0003](adr/0003-hebrew-first-bilingual-ui.md), DAT-7, risk R12.

<a id="dl-13"></a>
## DL-13 Hosting and security headers
- **Problem:** a static host is enough, but a strong Content Security Policy needs real HTTP headers.
- **Decision:** Cloudflare Pages (supports a `_headers` file). GitHub Pages can't set headers.
- **Status:** decided (Q-16). **Links:** [FEASIBILITY §2](FEASIBILITY.md).

<a id="dl-14"></a>
## DL-14 Local-only today, server and commercial use tomorrow
- **Problem:** v1 must stay simple and local, but a move to a server must not mean a rewrite (CON-8).
- **Decision:** ports and adapters (domain code never touches storage or UI directly); client-generated UUIDv7 IDs; `userId`, timestamps, soft delete and `schemaVersion` on every record; the backup format doubles as a future API contract.
- **In one sentence:** "I paid a small structural cost now so a server is an added adapter, not a rewrite."
- **Status:** decided. **Links:** [FEASIBILITY §7](FEASIBILITY.md), risk R13.

<a id="dl-15"></a>
## DL-15 Two scales that disagree
- **Problem:** weight is measured weekly at home and every two weeks on a seca analyser. The devices differ in calibration.
- **Decision:** trends are computed per device, never merged. No 7-day moving average (too few points); point-to-point change and a linear trend instead.
- **Status:** decided. **Links:** BOD-2, BOD-4, BOD-7.

<a id="dl-16"></a>
## DL-16 Body-fat and muscle mass
- **Problem:** the seca also reports body-fat and muscle mass.
- **Decision:** supported as optional measurement kinds (priority Could). Same per-device rules as weight.
- **Status:** decided (owner: optional, Q-22). **Links:** BOD-8.

<a id="dl-17"></a>
## DL-17 A public repository built from private health data
- **Problem:** the repository is public (portfolio), but development is driven by a real personal plan.
- **Decision:** the real file lives only in git-ignored `private/`; docs describe structure with synthetic examples; test fixtures are synthetic; a secret scan runs before commits (from Phase 5). Personal target values are not written into docs either.
- **Status:** decided. **Links:** AGENTS.md privacy rules, risk R11.

<a id="dl-18"></a>
## DL-18 The project folder was inside OneDrive
- **Problem:** cloud sync of a git repository and `node_modules` can corrupt files.
- **Decision:** moved to `C:\dev\coolcal`.
- **Status:** resolved (Q-17).

<a id="dl-19"></a>
## DL-19 Testing a PWA on a real iPhone from a Windows PC
- **Problem:** the storage and OCR spikes must run on the real iPhone. iOS only allows service workers and persistent storage on HTTPS, so a plain local network address (`http://192.168…`) is not enough. The real plan must not be uploaded anywhere.
- **Options:** (a) deploy the spike page (code only, no data) to a free Cloudflare Pages preview URL; (b) a temporary tunnel (e.g. Cloudflare Tunnel) to the PC; (c) a local HTTPS certificate trusted on the iPhone (fiddly).
- **Decision:** (a), approved by the owner on 2026-12-14. The page contains no personal data (a synthetic test image only); on the iPhone the plan is picked from the phone's own files and processed on the device. Nothing is installed from the App Store: the page is opened in Safari and added to the Home Screen, which is required to test storage the way the real app will run.
- **Status:** decided; deployment pending.

<a id="dl-20"></a>
## DL-20 OCR drops the leading digits of a line
- **Problem:** on the real plan, every line that *starts* with a multi-digit number lost all but the last digit: "180 g" became "0 g", "3–4" became "4" (synthetic examples). These are exactly the most important values (gram amounts). Numbers in the middle of a line were always correct.
- **Investigation:** the word box of the broken number was much narrower than the real number, so the digits are lost when Tesseract splits the right-to-left line into words. Six setting changes (language order, Hebrew only, layout modes, space handling) made no difference.
- **Options:** (a) accept it and rely on the review screen; (b) cloud OCR (rejected, DL-3); (c) **a targeted second pass**: re-read only the start of lines that begin with a number, using a digits-only English model; (d) image preprocessing (no evidence it targets this bug).
- **Decision:** (c), two-pass OCR.
- **Result:** numbers went from 31/37 to **37/37** on the real plan and 4/4 fixes on a synthetic image, with no false changes, for about +0.3 s per page.
- **In one sentence:** "I measured instead of trusting the confidence score, found that the OCR systematically broke the most important numbers, isolated the cause, and fixed it with a targeted second pass."
- **Status:** solved on the PC; iPhone confirmation pending. **Links:** [research/phase2-ocr.md](research/phase2-ocr.md), risk R2, IMP-12.

<a id="dl-21"></a>
## DL-21 Reading the PDF without a PDF library
- **Problem:** the plan PDF has to become page images for OCR. The usual tool, pdf.js, is a large dependency.
- **Finding:** the plan's pages are embedded JPEG images, so a ~25-line byte scanner can pull them out unchanged (verified byte-identical).
- **Decision:** use the scanner for the MVP. If a future PDF has no JPEG images, show "this file isn't supported, use a screenshot or enter manually"; add pdf.js only if that happens in practice.
- **Trade-off:** works only for this kind of image-only PDF. Accepted, because there is one dietitian and one format today.
- **In one sentence:** "I looked inside the file before adding a dependency, and 25 lines replaced a library."
- **Status:** decided.

<a id="dl-22"></a>
## DL-22 OCR download size: is the English model needed?
- **Problem:** the English model is 2.9 MB of the ~7.3 MB OCR download. It's used for the digit pass and for Latin text.
- **Test:** Hebrew model only, for both passes.
- **Result:** worse: 34/37 numbers, and the digit pass made false corrections.
- **Decision:** keep the English model. All OCR files are **lazy-loaded** (only when the user imports a plan) and then cached for offline use, so they don't slow down daily use.
- **Status:** decided. **Links:** [research/phase2-ocr.md](research/phase2-ocr.md), NFR-16.

<a id="dl-23"></a>
## DL-23 OCR confidence doesn't reveal errors
- **Problem:** Tesseract reported ~90% confidence on pages where the most important numbers were wrong.
- **Decision:** never trust page confidence. Validate each field (plausible gram ranges, known units, expected line patterns) and always show the review screen next to the page image.
- **In one sentence:** "A confident wrong answer is the dangerous one, so every number is validated and reviewed."
- **Status:** decided. **Links:** IMP-12.

<a id="dl-24"></a>
## DL-24 Throwaway spikes vs production code
- **Problem:** Phase 2 needs working code on the iPhone, but the app's architecture is designed only in Phase 3.
- **Decision:** spikes live in `spikes/` (git-ignored), with plain JavaScript and no build tool. Only the findings are kept, in `docs/research/`. Production code is written from scratch in Phase 5+.
- **Why:** spike code optimises for learning fast, not for quality. Keeping it out of the product avoids "temporary" code becoming permanent.
- **Status:** decided.

<a id="dl-25"></a>
## DL-25 "Safari can't open the page" after deploying
- **Problem:** on the iPhone, the spike's home page opened but every experiment page showed "Safari can't open the page".
- **Cause (reproduced locally):** Cloudflare Pages uses "pretty URLs": `/storage.html` answers with a redirect to `/storage`. The offline service worker had stored that *redirected* response and served it for the page. Browsers refuse to display a page from a cached redirected response, so both Safari and Edge failed in the same way.
- **How it was found:** a small local server that imitates Cloudflare's redirects, plus an automated headless-browser test that opens each page. It failed exactly like the iPhone before the fix and passed after it.
- **Fix:** the service worker stores clean (non-redirected) copies under both addresses, loads pages network-first (cache only when offline), and deletes the old broken cache when it updates. Verified: fresh install, upgrade from the broken version, and offline navigation.
- **Lesson for Phase 5:** test against the real host's URL behaviour, not only the dev server. Workbox (planned via vite-plugin-pwa) already cleans redirected responses, but the deploy preview must be part of the test checklist.
- **In one sentence:** "A difference between my dev server and the real host broke offline pages; I reproduced the host's behaviour locally, fixed the cache, and added it to the test checklist."
- **Status:** fixed; verified on the iPhone on 2026-12-14.

<a id="dl-26"></a>
## DL-26 7 MB of OCR files on the phone
- **Problem:** OCR needs ~7.3 MB on the phone (engine ~3.8 MB, English model 2.9 MB, Hebrew model 0.6 MB). Is that too much?
- **Context:** this is about the size of two or three iPhone photos. It is downloaded only when the user imports a plan for the first time, not when the app is installed, and daily use never loads it.
- **Options:** (a) download on first import and keep it (later imports are instant and work offline); (b) delete after every import and download again next time (about every two weeks); (c) a "remove import files" button in settings.
- **Decision (recommended):** (a) + (c). Keep after the first import; settings show the size and offer to remove it.
- **Measured:** first-time model loading took 0.7 s on the iPhone once downloaded.
- **Status:** decided as a recommendation; the owner may choose (b).

<a id="dl-27"></a>
## DL-27 Plan structure: one document or many tables
- **Problem:** a plan version holds day templates → meals → components → options → foods. Store them as separate database tables (normalised) or as one nested document?
- **Decision:** one document per plan version.
- **Why:** a version is immutable and always read whole (Today screen, editor, diff). One read, one write, no joins; immutability is easy to guarantee.
- **Trade-off:** you can't query "all options containing food X" directly. Not needed in the MVP; an index can be added later.
- **In one sentence:** "Immutable snapshots are documents, not rows."
- **Status:** decided. **Links:** [DATA_MODEL.md §4.3](DATA_MODEL.md).

<a id="dl-28"></a>
## DL-28 Using a food from the bundled dataset
- **Problem:** if diary entries pointed into the bundled dataset, a dataset update (new version of Tzameret) could change or remove foods that history and backups depend on.
- **Decision:** the first time a reference food is used, it is **copied** into the user's own database (food + profile, with its source ID and dataset version).
- **In one sentence:** "My data never depends on a file that a future release might change."
- **Status:** decided. **Links:** NUT-3, NUT-10, ADR 0005.

<a id="dl-29"></a>
## DL-29 How the screen learns that data changed
- **Problem:** totals must update immediately (DSH-4). Dexie offers "live queries" that do this automatically, but they tie the UI to Dexie.
- **Decision:** each use case announces what changed (`diary`, `plan`, …) **after** its transaction commits; screens re-run their queries.
- **Why:** keeps the UI independent of the storage technology (CON-8), and it mirrors how a server would push changes later.
- **Trade-off:** a bit more code than live queries; queries re-run more often than strictly needed (cheap at this size).
- **Status:** decided. **Links:** ADR 0006, [ARCHITECTURE.md §4.5](ARCHITECTURE.md).

<a id="dl-30"></a>
## DL-30 Build small things in-house or add libraries
- **Problem:** every npm package is code that runs with full access to health data (T8), and it adds size.
- **Decision:** in-house for small, well-specified pieces: UUIDv7, i18n catalogue, SVG charts, Hebrew search normalisation, PDF image extraction, CSV. Libraries for hard, mature problems: React, Dexie, Zod, tesseract.js, and a ~2 KB router (wouter).
- **Rule of thumb:** a library is justified when the problem is hard to get right and the library is mature. Otherwise, write and test it.
- **In one sentence:** "Five runtime dependencies, each justified in writing."
- **Status:** decided; each dependency still needs owner approval in Phase 5. **Links:** [ARCHITECTURE.md §7](ARCHITECTURE.md).

<a id="dl-31"></a>
## DL-31 Comparing plan versions ("what changed?")
- **Problem:** PLN-15 needs a diff between versions, and adherence should be comparable across versions. If every version had brand-new IDs, "the same lunch protein" couldn't be recognised.
- **Decision:** meals, components and options have **stable keys** that are copied when a version is duplicated. A diff matches by key.
- **Status:** decided. **Links:** [DATA_MODEL.md §4.3](DATA_MODEL.md).

<a id="dl-32"></a>
## DL-32 Where targets live
- **Problem:** targets (kcal, protein…) may change with the plan or on their own (a verbal update from the dietitian).
- **Options:** (a) inside the plan version; (b) a separate timeline of targets with their own effective dates.
- **Decision (proposed):** (a). A target change = duplicate the version, edit the targets, activate from a date. Duplicating is fast (PLN-15), and history shows exactly which plan **and** targets were in force on each day.
- **Trade-off:** one more version per target change.
- **Status:** decided; approved by the owner on 2026-12-14.

<a id="dl-33"></a>
## DL-33 Schema version per record or per database
- **Problem:** FEASIBILITY §7 suggested a `schemaVersion` on every record.
- **Decision:** track it per database and per backup instead. Migrations always run over the whole database, so a per-record field adds noise and no value. Records keep `id`, `userId`, timestamps and `deletedAt` for future sync.
- **Status:** decided (supersedes that FEASIBILITY note).

<a id="dl-34"></a>
## DL-34 Backup encryption: PBKDF2 or Argon2
- **Problem:** the passphrase must be turned into a key in a way that makes guessing slow.
- **Decision:** PBKDF2-SHA-256 with 600,000 iterations + AES-256-GCM, both built into the browser. Argon2id is stronger against GPUs but needs a WASM dependency and a lot of memory on the phone. The file records its algorithm, so it can be upgraded later.
- **In one sentence:** "Built-in, standard crypto with a documented upgrade path, instead of a new dependency."
- **Status:** decided. **Links:** ADR 0008, T3, T4.

<a id="dl-35"></a>
## DL-35 Meal states: stored or computed
- **Problem:** a meal can be not started, partial, complete or skipped (CHK-7). Storing all of them risks contradictions (e.g. "complete" while entries were deleted).
- **Decision:** store only "skipped", because it is an explicit user choice. The other states are computed from the entries. A day with nothing logged is "no data", never "skipped" and never zero intake.
- **Status:** decided; refined by the owner's answer in DL-38.

<a id="dl-36"></a>
## DL-36 Which day an entry belongs to
- **Problem:** eating after midnight, and travel across time zones, can move entries to the wrong day.
- **Decision:** the diary day is computed **once, when logging** (local time minus the day-start hour, default 04:00) and stored. It is never recomputed, so travelling doesn't move history.
- **Status:** decided; 04:00 approved by the owner (Q-9). **Links:** [DATA_MODEL.md §6](DATA_MODEL.md), US-13.

<a id="dl-37"></a>
## DL-37 Eating out at a restaurant
- **Problem:** sometimes a planned meal is replaced by a restaurant meal. None of the plan options fit, and the nutrition values are unknown.
- **Options:** (a) log it as many unplanned foods; (b) skip the meal (wrong: something was eaten); (c) **one "eaten out" action for the whole meal**.
- **Decision:** (c). A short description, and optionally the user's own kcal/macro estimate, labelled "user estimate". Without an estimate, nutrients are unknown and the day's totals show "incomplete" rather than a made-up number.
- **Why:** it is honest (no invented values, CON-4 and NUT-6) and fast for a rare event. The dietitian report shows it clearly.
- **In one sentence:** "When the true value is unknown, the app says so instead of guessing."
- **Refined by the owner (2026-12-14):** it only happens at **lunch**, so it is a **checkbox next to the lunch title** (one tap), not a form for every meal. Each meal has an "allow eaten out" setting (default: lunch only), so it can be enabled elsewhere if habits change.
- **Status:** decided (owner request, 2026-12-14). **Links:** CHK-14, US-4b.

<a id="dl-38"></a>
## DL-38 An unmarked meal: skipped (0) or unknown?
- **Problem:** the original design never treated an unmarked meal as zero, to protect averages from forgotten logging. The owner's view: if nothing was entered for a meal once the day is over, nothing was eaten.
- **Tension:** "forgot to log" and "didn't eat" look identical in the data. Counting a forgotten **day** as zero would make weekly averages look like fasting days.
- **Decision (middle ground):** at the **meal** level, follow the owner: once the day has ended, an unmarked meal in a day that has other entries is **skipped (automatic) = 0**, shown differently from an explicit skip. At the **day** level, keep the protection: a day with nothing logged at all is "no data" and is left out of averages.
- **In one sentence:** "A missing meal in a logged day means 'didn't eat'; a completely empty day means 'didn't log'."
- **Status:** decided with the owner on 2026-12-14. **Links:** CHK-7, US-4, [DATA_MODEL.md §4.5](DATA_MODEL.md).

<a id="dl-39"></a>
## DL-39 Which way time flows in charts in a Hebrew UI
- **Problem:** in a right-to-left interface, should a time chart run right → left (newest on the left) or keep the common left → right?
- **Options:** (a) mirror it, consistent with reading direction and with the progress bars that fill from the right; (b) keep left → right, as in most charts and in English.
- **Proposed:** (a) in Hebrew and (b) in English.
- **Decision (owner, 2026-12-14):** (b), **left → right in both languages**. It matches how charts are usually read, also by Hebrew readers. The chart is drawn with `dir="ltr"`, and its labels stay in the UI language.
- **Status:** decided. **Links:** [UX.md §7](UX.md), BOD-3.

<a id="dl-40"></a>
## DL-40 "Complete meal": confirmation dialog, undo, or not at all
- **Problem:** CHK-6 said "complete meal" logs default options "with confirmation". A dialog adds a tap every time, for an action that is easy to reverse.
- **Proposed:** no dialog. Log immediately and show an undo bar (CHK-10). The meal walkthrough is then 3 taps for a whole on-plan day.
- **Decision (owner, 2026-12-14):** **no "complete meal" action at all.** Today is a plain checklist with checkmarks: one tap per item, a second tap unchecks it, and an item left unmarked is handled by DL-38. 10 taps for an on-plan day, still within the 15-tap goal.
- **Why:** the owner prefers one clear way to log. A shortcut that logs items you didn't look at can record things you didn't eat.
- **In one sentence:** "The user chose clarity over a shortcut, and the tap budget still holds."
- **Status:** decided. **Links:** CHK-6, CHK-10, NFR-3, [UX.md §3.1](UX.md).

<a id="dl-41"></a>
## DL-41 Wireframes: drawings, a document, or a clickable prototype
- **Problem:** the Phase 4 exit criterion is "an on-plan day logged in ≤ 15 taps". Static drawings can't show that convincingly.
- **Decision:** a clickable low-fidelity prototype of 6 phone screens with synthetic data and a **live tap counter**, opened on the iPhone itself. UX.md in the repository holds the flows, the walkthrough result, the component inventory and the accessibility checklist.
- **Trade-off:** the prototype lives on a private design canvas, not in Git (it needs that canvas's runtime). Screenshots are added to the README later.
- **Status:** decided.

<a id="dl-42"></a>
## DL-42 Undo: a global button, or reversing each action in place
- **Problem:** the prototype had an "undo last action" button. On a checklist it is redundant (tapping again reverses a checkmark), and it isn't obvious *which* action it undoes. The water counter was the one place without a natural way back.
- **Decision (owner, 2026-12-14):** no global undo. Each action is reversed where it was made: tap the checkmark again, untick "skip" or "eaten out". Water gets a **"−" button next to the glass that asks for confirmation** before removing one glass.
- **Why the confirmation only on "−":** adding water is harmless and frequent; removing is rare, and a mis-tap on "−" would silently lower the day's total.
- **In one sentence:** "Every action is reversed where it happened; only the one destructive shortcut asks first."
- **Status:** decided. **Links:** CHK-10, HYD-2, US-8.

<a id="dl-43"></a>
## DL-43 npm audit: moderate findings in build-time tools
- **Problem:** `npm audit` reports 4 moderate findings (glob/minimatch inside workbox-build, pulled in by vite-plugin-pwa ≥ 1.2). The suggested "fix" downgrades vite-plugin-pwa to 1.1.0.
- **Options:** (a) downgrade the PWA plugin; (b) override the nested versions by hand; (c) accept them, because they run only on the developer machine and in CI, never in the app.
- **Decision:** (c). `npm audit --omit=dev` (what ships to the phone) reports 0. CI fails on **high** findings in runtime dependencies.
- **Why:** the affected code runs at build time on trusted input (our own file globs). A downgrade would bring older code with its own bugs; manual overrides break silently.
- **Trade-off:** the full `npm audit` stays noisy until workbox updates. Re-check on each dependency update.
- **In one sentence:** "The warnings are in a build tool that never reaches the phone, so we watch them instead of downgrading."
- **Status:** decided (2026-12-14). **Links:** THREAT_MODEL T8.

<a id="dl-44"></a>
## DL-44 Fonts: the prototype's Rubik, or the phone's own fonts
- **Problem:** the prototype used Rubik. A web font must be either loaded from Google (a third party learns who opens the app, T10) or bundled (~100+ KB per weight).
- **Options:** (a) Google Fonts; (b) self-hosted Rubik; (c) system fonts (San Francisco and the Hebrew system font on iPhone).
- **Decision:** (c) for the MVP.
- **Why:** zero network requests, zero bytes, native look on iOS, and the CSP stays `font-src` free. Hebrew system fonts on iPhone are good.
- **Trade-off:** the app looks slightly different from the prototype and across platforms. Self-hosting Rubik remains a later option.
- **In one sentence:** "The phone's own fonts are private, free and already there."
- **Status:** decided (2026-12-14). **Links:** T10, NFR-16, UX.md §3.

<a id="dl-45"></a>
## DL-45 Which GitHub identity publishes the code
- **Problem:** the global git configuration on the PC uses the owner's university email, and the code will be public. A public commit shows the author's email forever.
- **Options:** (a) the university account; (b) the personal account with the GitHub noreply address; (c) the personal account with the personal email.
- **Decision (owner):** personal account `taeerch`, personal email, set **only in this repository's** git config. The global (university) setting is unchanged. The one local commit was re-authored before the first push.
- **Also decided:** no commit or push without the owner seeing the exact message, author and files first (AGENTS.md).
- **Trade-off:** the personal email is visible in the public history. Switching to the noreply address later only affects new commits.
- **In one sentence:** "The project is published under the owner's personal identity, and nothing is published without her approval."
- **Status:** decided (2026-12-14).

<a id="dl-46"></a>
## DL-46 Secret scanning in CI
- **Problem:** a public repository must never receive a token, a key or personal data by mistake.
- **Options:** (a) the gitleaks GitHub Action; (b) download the gitleaks binary in CI; (c) GitHub's built-in secret scanning only.
- **First choice:** (a), pinned to a commit SHA.
- **What happened:** the first push failed in the action, not because of a leak. On a push the action scans from the parent of the first pushed commit, and the repository's very first commit has no parent, so its git command failed ("Unexpected exit code [1]"). A local full-history scan with gitleaks 8.30.1 found no leaks.
- **Decision (revised, 2026-12-14):** (b). CI downloads gitleaks 8.30.1, checks its SHA-256 against a value pinned in the workflow, and scans the **whole history** on every push.
- **Why:** no edge case on the first push; it always scans everything (the action scans only the new commits); the tool is MIT while the action has a proprietary licence; nothing is sent to a licence server. GitHub's own push protection can be turned on as well.
- **Trade-off:** the version and checksum are updated by hand. The full scan grows with history, but stays well under a second for a project this size.
- **In one sentence:** "Every push re-scans the whole history with a pinned, verified copy of gitleaks."
- **Status:** decided (2026-12-14). **Links:** THREAT_MODEL T12, CON-7.

<a id="dl-47"></a>
## DL-47 Hosting: Cloudflare Pages or Cloudflare Workers
- **Problem:** the plan (and the Phase 2 spike) used Cloudflare Pages. When the owner created the project, the Cloudflare dashboard offered only Workers. The first attempt, a Worker without a configuration file, failed.
- **Options:** (a) look for a way to keep creating Pages projects; (b) Workers static assets with a small `wrangler.jsonc`; (c) a different host (GitHub Pages, Netlify).
- **Decision:** (b). `wrangler.jsonc` serves `dist/` with no server code, `single-page-application` fallback for direct links, observability off.
- **Why:** Cloudflare presents Workers as the successor of Pages. Workers static assets support the same `_headers` file, so the CSP and HSTS work unchanged. GitHub Pages cannot set response headers (CSP, `frame-ancestors`, T14).
- **Trade-off:** one more config file; the deploy uses Cloudflare's `wrangler` tool at build time (not a project dependency). The DL-25 redirect lesson must be re-checked on the new host.
- **In one sentence:** "Cloudflare moved static sites from Pages to Workers; we followed with a 10-line config and kept the same security headers."
- **Verified (2026-12-14):** all security headers arrive on every path; `/index.html` gets a 307 to `/`, but the precached copy is clean (`redirected: false`), so DL-25 does not recur; headless Edge opens all four tabs offline with no errors; the owner installed the app on her iPhone and it opens from the Home Screen. Per-version preview addresses are turned off.
- **Status:** decided and verified. **Links:** ADR 0002, T10, T14, DL-19, DL-25.

<a id="dl-48"></a>
## DL-48 Water glass size: 150 ml or 250 ml
- **Problem:** the prototype review set the default glass to 150 ml (HYD-1). On 2026-12-15 the owner asked for each glass to count as 250 ml.
- **Options:** (a) keep 150 ml; (b) 250 ml default; (c) ask for the amount on every tap.
- **Decision (owner, 2026-12-15):** (b), 250 ml per tap. The size stays a setting (HYD-1), so it can change again without code changes.
- **Why:** the owner's choice. Changing the default (instead of asking each time) keeps water at one tap per glass.
- **Trade-off:** smaller drinks are over-counted unless a custom amount is entered (post-MVP, HYD-2).
- **In one sentence:** "One tap is one glass, and the owner set a glass to 250 ml."
- **Status:** decided. **Links:** HYD-1, US-8, DL-42.

<a id="dl-49"></a>
## DL-49 Expected failures: exceptions or result values
- **Problem:** some calculations can fail for ordinary reasons, e.g. "2 slices" cannot become grams when the slice weight is unknown (NUT-4). The screen must then ask the user, not crash.
- **Options:** (a) throw exceptions and catch them in the UI; (b) return a `Result` value (`ok` with the value, or `error` with a typed reason); (c) return `null`.
- **Decision:** (b) for expected failures (missing density or gram weight). Exceptions stay only for programming errors, e.g. a day-start hour of 25.
- **Why:** TypeScript forces the caller to handle the failure case, and the typed reason tells the UI what to ask for ("how many grams is a slice?"). `null` would lose the reason.
- **Trade-off:** slightly more verbose call sites.
- **In one sentence:** "A missing slice weight is a question for the user, not a crash, so the code returns it as a value."
- **Status:** decided (2026-12-15). **Links:** NUT-4, US-6.

<a id="dl-50"></a>
## DL-50 A nutrient that is absent from a record
- **Problem:** NUT-6 says an unknown value is stored as `null`, never 0. But a record may also simply lack a nutrient, e.g. sodium on an old entry recorded before sodium was tracked (NUT-2).
- **Options:** (a) treat absent as 0; (b) treat absent as unknown, like `null`; (c) require every record to list every nutrient.
- **Decision:** (b). In totals, a nutrient that is absent from any entry is marked incomplete ("≥ X").
- **Why:** treating absent as 0 would understate totals silently, the exact error NUT-6 forbids. (c) would force a migration each time a nutrient is added, which NUT-2 rules out.
- **Trade-off:** a newly tracked nutrient shows as incomplete for periods that include older entries. That is accurate.
- **In one sentence:** "If a number was never recorded, the total says 'at least', never pretends it was zero."
- **Status:** decided (2026-12-15). **Links:** NUT-2, NUT-6, US-6.

<a id="dl-51"></a>
## DL-51 "2 slices": keep the unit or convert to grams
- **Problem:** the plan writes many amounts as pieces or household units ("2 slices", "2 tablespoons"). Nutrient values are per 100 g, so a calculation needs grams. The earlier rule (NUT-4) was to ask for the weight while logging.
- **Options:** (a) show everything in grams; (b) keep the written unit and **require** the gram weight; (c) keep the written unit, show grams in parentheses when known, and make the weight **optional**.
- **Decision (owner, 2026-12-15):** (c). "2 slices" stays "2 slices"; "2 slices (60 g)" when the weight is known. Without a weight, the entry is saved and its nutrients are unknown, so totals show "≥ X (incomplete)".
- **Why:** the plan and the person both think in slices; a gram figure is extra information, not a replacement. Making it optional keeps logging fast. Often the weight will be known anyway: Tzameret has household-unit weights per food (ADR 0005), and a weight typed once is remembered.
- **Trade-off:** days with a weightless item have incomplete totals until the weight is added. Still no number is ever guessed (NUT-4, NUT-6).
- **In one sentence:** "The app speaks the plan's language (slices), shows grams only when it knows them, and never pretends."
- **Status:** decided. **Links:** CHK-8, NUT-4, NUT-6, US-6, DL-50.

<a id="dl-52"></a>
## DL-52 Default amount when a range is checked
- **Problem:** one tap logs the prescribed amount (CHK-2). For "3–4 slices", "at least 2" or "up to 2" there is no single prescribed number.
- **Options:** (a) the lower number; (b) the upper number; (c) the middle of a range; (d) always ask (one more tap each time).
- **Decision (owner, 2026-12-15):** range and "at least" → the lower number; "up to" → the upper number. The number is always shown in the row and can be changed. For ranges and bounds the checkbox is replaced by − / + buttons (DL-54).
- **Why:** no extra taps (the 10-tap day stays 10); the logged number is visible, so nothing is hidden.
- **In one sentence:** "A range logs its lower number, visibly, and one tap on + or − changes it."
- **Status:** decided. **Links:** Q-26, CHK-2, CHK-3, DL-54.

<a id="dl-53"></a>
## DL-53 All test files failed at once (Vitest module cache, then the drive-letter case)
- **Problem:** every test file failed before running a single test, with `TypeError: Cannot read properties of undefined (reading 'config')` at the first `describe`. Minutes earlier the same files passed. It happened twice.
- **First fix (not enough):** deleting the cache folders (`node_modules/.vitest-cache`, `node_modules/.vite/vitest`) made the tests pass, but the error came back after the next change.
- **Root cause, reproduced:** Vitest 5 saves pre-processed modules to disk by default (`fsModuleCache`). A plain test run fills that cache; a later run **with coverage** reuses those modules (which lack the coverage instrumentation) and fails to start. From then on every run fails until the cache is deleted. Our `npm run check` runs coverage, so editing and re-checking triggered it. Reproduced with: clean → plain run (passes) → coverage run (fails) → plain run (fails).
- **Options:** (a) delete the cache by hand when it happens; (b) separate caches for plain and coverage runs; (c) turn the module cache off.
- **Decision:** (c), `fsModuleCache: false` in `vite.config.ts`. The same sequence now passes four times in a row and no cache folder is created.
- **Why:** the test suite runs in seconds, so the cache saves almost nothing, and a tool that sometimes refuses to start costs far more. CI was never affected because it starts clean.
- **Trade-off:** slightly slower re-runs on large suites. Revisit when Vitest fixes this.
- **In one sentence:** "When every test fails in the same place before running, suspect the tool's cache, then prove it with a reproduction before changing the setup."
- **Seen once more (2026-12-15):** after the fix, one `npm run check` run failed every test file before any test ran. The error text was not captured, and six later attempts of the same sequence passed. If it happens again: save the full log (`npm run check > check.log 2>&1`) before re-running.
- **A second trigger (2026-12-15, Phase 6 part 3):** the same error came back five times during one session, with the module cache off. What was observed:
  - The error and its twin, `Vitest failed to find the current suite`, mean the test file got a *second copy* of Vitest's module, not the one the runner set up.
  - The failing state lasted for several runs and then cleared, without any change to code or settings. The test environment (jsdom or node) and the worker pool (forks or threads) made no difference.
  - Twice, it cleared right after a `vite preview` server, started in the background from the same shell, was stopped. With a fresh preview running the tests still passed, so the server alone is not the cause. This is a correlation, not a proven cause.
  - Not seen in CI, which starts clean and runs no background servers.
  - Later the same day it happened again with **no** background server or other Node process running, so the preview server is not the trigger. Deleting Vitest's only remaining cache file (`results.json`) did not help. Removing a recent `vite.config.ts` change did not matter either: the tests passed both with and without it a minute later. The pattern that held every time: a failing state appears by itself, lasts a few minutes, and clears by itself.
  - **Where it breaks (verified in Vitest's code):** `describe` reads `runner.config` from a module-level variable that the runner fills in before each file. In the failing state it is empty, so the test file was given a **second instance** of the Vitest module. Most failures came right after new test files were written. The working directory is the same in passing and failing runs (`C:\dev\coolcal`), so a drive-letter case mismatch is ruled out. Why a second instance is loaded is still unknown.
- **Second trigger found and reproduced (2026-12-15, part 5):** it is the **drive-letter case** after all. The editor opens the project as `c:\dev\coolcal` (lower-case `c:`), and some shells start there. When Vitest starts from that folder, it loads a second copy of itself and every file fails. Starting from `C:\dev\coolcal` works. The earlier check "same working directory in passing and failing runs" was wrong: it printed the directory from a shell that had already moved to `C:`, not from the shell that ran the failing tests. That is also why the failing state seemed to "clear by itself": it lasted until a command happened to change directory. Reproduced on demand: the same command, started with each spelling of the folder, fails with `c:` and passes with `C:`, every time.
- **Fix:** `npm test`, `npm run test:watch` and `npm run coverage` (and so `npm run check`) now run Vitest through `tools/vitest.mjs`, which starts it from the upper-case spelling of the folder. Verified: started from `c:\dev\coolcal`, the wrapper passes; plain `npx vitest` from there still fails. Running `npx vitest` directly is not affected only when the shell is already in `C:\…`.
- **In one sentence (second trigger):** "The test tool broke whenever the project folder was spelled with a small 'c:', and the 'it clears after a few minutes' pattern was only which shell happened to run the command."
- **Status:** first cause solved (2026-12-15); second cause **solved** (2026-12-15, part 5). Upstream report possible: Vitest on Windows with a lower-case drive letter in the working directory.

<a id="dl-54"></a>
## DL-54 Small deviations: a sheet, or − / + on the row
- **Problem:** real eating often differs a little from the plan ("10 g more chicken", "one more slice"). Opening a sheet each time costs 3 taps. Ranges ("3–4 slices") have no single number for a checkbox.
- **Options:** (a) only the amount sheet (½ ¾ 1 1½ other); (b) − / + buttons on every quantified row, with the sheet kept for big changes; (c) a slider.
- **Decision (owner, 2026-12-15):** (b). Step: 10 g / 10 ml, or 1 piece or household unit. On ranges and bounds, − / + **replace** the checkbox; the first + logs the lower number (DL-52). On exact items the checkbox stays, with − / + beside it. Reaching 0 removes the entry.
- **Why:** a deviation becomes 1 tap and is recorded honestly instead of being ignored. A range is logged in the same 1 tap as a checkmark, so the 10-tap day stays 10.
- **Trade-off:** three controls per row on a narrow phone screen. The row must keep ≥ 44 pt targets and clear labels; checked in the accessibility checklist and on the iPhone. A slider was rejected: imprecise and hard to use with one thumb.
- **In one sentence:** "Small differences from the plan are one tap on + or −, so they actually get recorded."
- **Status:** decided. **Links:** CHK-2, CHK-3, CHK-15, US-4, DL-52.

<a id="dl-55"></a>
## DL-55 Database schema: all stores now, or one feature at a time
- **Problem:** part 2 needs only the profile, settings, goals, measurements and meta stores. Plans, diary, foods, water and the rest come in later parts.
- **Options:** (a) add stores as features arrive, with a new database version each time; (b) declare every MVP store from DATA_MODEL §5 in version 1.
- **Decision:** (b).
- **Why:** each new IndexedDB version is an upgrade that runs on the phone, a step that can fail and must be tested. Empty stores cost nothing. The model was already reviewed and approved (Phase 3).
- **Trade-off:** if a later part needs a different index, that part still adds version 2 with a migration. A test checks that version 1 contains exactly the planned stores.
- **In one sentence:** "The whole approved model goes into the first database version, so the phone has fewer upgrades to survive."
- **Status:** decided (2026-12-15). **Links:** DATA_MODEL §5, §9, ADR 0007.

<a id="dl-56"></a>
## DL-56 Testing use cases without a browser database
- **Problem:** use cases (e.g. onboarding) save through ports. Tests must run fast and offline, but must also prove the real database behaves the same way.
- **Options:** (a) test only against Dexie on a simulated IndexedDB; (b) in-memory repositories for use-case tests, plus **one contract suite that runs against both** the in-memory and the Dexie adapter; (c) mock every call.
- **Decision:** (b). The contract covers: reads see committed writes; a failure inside a write keeps nothing (NFR-5); duplicate ids fail; overlapping transactions both complete; a read cannot write. Test files may wire adapters directly (they are small composition roots), so the lint layer rule is off for `*.test.*` files only; production code keeps it (checked with a deliberate forbidden import).
- **Why:** mocks (c) test the code against our guesses. The shared contract makes the fast fake trustworthy.
- **Trade-off:** two adapters to keep in step; the contract suite is what keeps them honest.
- **In one sentence:** "One set of rules, run against the real database and the fake one, so the fake can be trusted."
- **Status:** decided (2026-12-15). **Links:** ADR 0006, NFR-5, CON-8.

<a id="dl-57"></a>
## DL-57 A UI test that failed now and then: a real race, first misdiagnosed
- **Problem:** "shows onboarding in Hebrew, right to left" failed once, then passed in 8 full runs.
- **First diagnosis (wrong):** a timeout. The test waits for the screen for 1 second, and the machine was busy, so the wait limit was raised to 3 seconds. That changed nothing about the cause.
- **Real cause, found by reproducing it:** the error was `expected '' to be 'rtl'`. The heading was already on screen, but the page direction was not set yet. `I18nProvider` set `dir` in `useEffect`, which React runs only **after the browser paints**. So for a moment the screen could show in the wrong direction. A real (brief) product bug, not just a test problem.
- **Fix:** `useLayoutEffect`, which runs before painting. The wait-limit change was removed again, because it did not address the cause and could hide real slowness later. Verified: plain run + coverage run, three rounds in a row, all green.
- **Lesson:** read the exact assertion message before choosing a fix; "it is probably slow" is a guess.
- **In one sentence:** "A flaky test pointed at a real flash of the wrong text direction; reading the exact error, not guessing, found it."
- **Status:** solved (2026-12-15). **Links:** I18N-1, I18N-2.

<a id="dl-58"></a>
## DL-58 Hebrew sentences with English units or numbers inside
- **Problem:** in "בשימוש 0.5MB מתוך 10.7 GB" the browser's bidirectional algorithm moved "GB" to the wrong side of the number (seen in a screenshot of Settings).
- **Options:** (a) avoid mixed sentences; (b) wrap each value in `<bdi>` in every component; (c) wrap every inserted value in Unicode isolate marks (FSI … PDI) inside the message formatter.
- **Decision:** (c), in one place: `format()` in the message catalogue.
- **Why:** it fixes every current and future sentence at once and works in plain-text contexts too (e.g. `aria-label`), where `<bdi>` is not possible.
- **Trade-off:** the marks are invisible characters inside strings; tests account for them.
- **In one sentence:** "Every number or English word placed inside a Hebrew sentence is isolated, so it keeps its own direction."
- **Status:** decided (2026-12-15). **Links:** I18N-3.

<a id="dl-59"></a>
## DL-59 First-load size doubled (70 → 130 KB)
- **Problem:** the first real screens load Dexie (database) and Zod (validation), so the initial JavaScript grew from 70.5 KB to 130.4 KB gzipped.
- **Options:** (a) accept it; (b) load Dexie/Zod later (they are needed on the first screen, so this gains nothing); (c) switch to the smaller `zod/mini`.
- **Decision:** (a) for now. The budget is 500 KB (NFR-16) and the app is cached by the service worker after the first visit.
- **Trade-off:** if the size approaches the budget, (c) is the first lever.
- **In one sentence:** "The database and validation libraries cost 60 KB once, well within budget, and are cached after that."
- **Status:** accepted (2026-12-15). **Links:** NFR-16, ARCHITECTURE §7.

<a id="dl-60"></a>
## DL-60 Plan files (PDF, page images) are not in the backup yet
- **Problem:** the database has a `blobs` store for the dietitian's PDFs and page images (import, later). A JSON backup cannot hold binary files as they are.
- **Options:** (a) put them in the JSON as base64 (a third larger, and the whole file must fit in memory); (b) a ZIP with the JSON plus the files (needs a ZIP library); (c) leave them out until the import feature exists.
- **Decision:** (c). The backup format says `includesFiles: false`; restore clears the `blobs` store along with everything else. The choice between (a) and (b) is made with the import feature, when real file sizes are known.
- **Why:** today the store is always empty, so there is nothing to lose, and the format already carries the flag the future version needs.
- **Trade-off:** when import is built, the format version goes up and the restore code must handle both versions (the migration step exists for this).
- **In one sentence:** "The backup covers every record; the plan's original PDF joins it when there is a PDF to back up."
- **Status:** decided, temporary (2026-12-15). **Links:** DAT-1, DATA_MODEL §8, ADR 0008.

<a id="dl-61"></a>
## DL-61 iPhone opens the share sheet only right after a tap
- **Problem:** Safari opens the share sheet (Save to Files, iCloud Drive, Mail) only as the direct result of a tap. Encrypting the backup first takes about a second (600,000 key-derivation rounds), so "tap → encrypt → share" may be refused.
- **Options:** (a) one button, and hope the delay is short enough; (b) two steps: "prepare backup" (encrypts), then "save or share the file" (opens the sheet at once); (c) fewer rounds to make it faster.
- **Decision:** (b). Where sharing files is not supported (most desktop browsers), the file is downloaded instead. The backup counts as saved (and the reminder resets) only when the sheet was not cancelled.
- **Why:** it works whatever the phone's speed, and it does not weaken the encryption.
- **Trade-off:** one extra tap. A download cannot tell whether the user really kept the file, so it counts as saved.
- **In one sentence:** "The phone only shares a file right after a tap, so the app prepares the file first and shares it on the next tap."
- **Status:** decided (2026-12-15); **to verify on the owner's iPhone** (share sheet, Save to Files, then restore from Files). **Links:** DAT-1, DAT-5, ADR 0008.

<a id="dl-62"></a>
## DL-62 A backup file is untrusted input
- **Problem:** restore reads a file from outside the app (T7). A damaged or crafted file must not corrupt data, run code or freeze the phone.
- **Decision:** checks in this order, and nothing is written until all pass and the user confirms:
  1. Size limit before reading (about 100 MB).
  2. The encryption settings are checked before any work: a file that demands, say, a billion key-derivation rounds is refused (accepted range 100,000 to 5,000,000).
  3. AES-GCM checks integrity; the file's header (settings, salt, IV) is bound to the ciphertext, so changing any of it fails decryption.
  4. Every record is validated: strict schemas for the stores that exist today (extra fields are refused); stores of features not built yet must at least carry their key.
  5. Duplicate keys are refused; a newer format version asks to update the app.
  6. The summary (date, version, record count) is shown and the user confirms (T18). Then everything is replaced in one transaction: on any failure the old data stays.
- **Why:** each check is cheap, and together they make "restore" safe to try with any file.
- **Trade-off:** AES-GCM cannot tell a wrong passphrase from a damaged file, so the message says "wrong passphrase, or the file is damaged".
- **In one sentence:** "A backup file is treated like anything from the internet: checked completely, shown to the user, and only then written, all or nothing."
- **Status:** decided (2026-12-15). **Links:** T7, T18, DAT-2, ADR 0008.

<a id="dl-63"></a>
## DL-63 What "delete all data" deletes
- **Problem:** DAT-4 asks for "delete all data". Should it also remove the app itself (cached files) and the database structure?
- **Options:** (a) empty every store in one transaction; (b) delete the whole database; (c) also clear the service worker cache.
- **Decision:** (a). The app returns to onboarding at once. Saved backup files are outside the app and are not touched (the screen says so).
- **Why:** (b) fails while the database is open in another tab and needs a reload; (c) removes the app, not data, and would break offline use until the next visit.
- **Trade-off:** the empty database structure stays, which holds no personal data.
- **In one sentence:** "Delete all empties every record on the device in one step, keeps the app working, and leaves backup files alone."
- **Status:** decided (2026-12-15). **Links:** DAT-4, NFR-13.

<a id="dl-64"></a>
## DL-64 Screenshots of an old version (a leftover test browser)
- **Problem:** while checking the new backup screen in a headless browser, the screen showed "page not found" although all tests passed. The page had loaded an old version of the app.
- **Cause:** a browser started for earlier screenshots was still running on the same debugging port, so the script connected to it, with its old profile and cached app, instead of a fresh one.
- **Decision:** stop the leftover test browsers (only the ones started for screenshots) before taking new ones, and check that the loaded script is the one just built.
- **In one sentence:** "Before trusting a screenshot, check that it shows the version just built."
- **Status:** solved (2026-12-15). Related: DL-53 (another leftover background process).

<a id="dl-65"></a>
## DL-65 PDF import moves from last to right after backup
- **Problem:** the owner's main need is to upload the dietitian's PDF and get a ready plan, not to build one by hand (owner, 2026-12-15). The ROADMAP had import as step 11 of 12, after a manual editor, the checklist, history, body, water and workouts, so the main feature would arrive last.
- **Options:**
  - (a) keep the order: catalogue → manual editor → checklist → … → import;
  - (b) plans → **import** (OCR, parser, review screen that is also the editor) → **Today checklist** → catalogue → the rest;
  - (c) catalogue first, then import, so foods can be matched during the first review.
- **Decision:** (b). New order: 4 plan model and storage; 5 PDF import with review (PLN-1: the review screen is the editor, so manual editing comes with it); 6 Today checklist; 7 food catalogue and matching (IMP-7); then history and report, body, water and coffee, workouts, polish.
- **Why:** it is the shortest path to daily use of the real plan. The risky part (OCR) was already measured in Phase 2: 37/37 numbers, 2.5 s on the iPhone (ADR 0004). Unknown nutrients are already a supported state (DL-50), so the checklist can work before the catalogue.
- **Trade-off:** entries logged before the catalogue exists have no calories or macros; daily totals show "incomplete" until then. When a food is matched later, the app can offer to fill in the missing values for earlier entries. This only fills unknown values and never changes known ones, so history stays trustworthy (DL-10). The parser is tuned to one dietitian's layout (R3); anything it misreads is fixed on the review screen.
- **In one sentence:** "The feature the owner needs most, PDF to a ready plan, was scheduled last, so it moved up, and calories join a little later."
- **Status:** decided (2026-12-15, owner priority). Supersedes the "PDF import stays late" line in the ROADMAP and the "plan editor is built first" consequence of ADR 0004 (the editor is now the review screen, built together with import). **Links:** IMP-1…IMP-12, PLN-1, ADR 0004, DL-2.

<a id="dl-66"></a>
## DL-66 Where the OCR engine and language data come from
- **Problem:** on-device OCR (ADR 0004) needs the tesseract.js worker, its WebAssembly core (~3.8 MB) and the Hebrew and English language data (~3 MB together). The app's security policy only allows files from its own address (T10), and the app must work offline once installed.
- **Options:**
  - (a) load them from a public CDN (the library's default);
  - (b) commit the files to the repository;
  - (c) take them from npm packages at build time and serve them from the app's own `/ocr` folder.
- **Decision:** (c). `tesseract.js` (approved earlier) brings the worker and core. The language data comes from two dev-only packages, `@tesseract.js-data/heb` and `@tesseract.js-data/eng` (the same `4.0.0_best_int` models measured in Phase 2). A build step (`tools/ocr-assets.mjs`) copies them to `public/ocr` and **checks their SHA-256 hashes**: a different model fails the build. The files are not in the first download: they load on the first import and the service worker keeps them for offline use.
- **Why:** (a) breaks the security policy and sends a request to a third party; (b) puts 10 MB of binaries in git. (c) keeps one source of truth, and the hash check makes a silent model change impossible.
- **Trade-off:** the first import needs a connection and downloads about 7 MB (the screen says so). Two more dev dependencies.
- **In one sentence:** "The text-recognition files are served by the app itself, checked against the models we measured, and downloaded only when the first PDF is imported."
- **Status:** decided (2026-12-15). **Links:** ADR 0004, IMP-1, T10, NFR-3.

<a id="dl-67"></a>
## DL-67 Page images are kept with the draft, on the device only
- **Problem:** the review screen should show the original pages next to what was read (IMP-5), also after the app is closed and reopened mid-review.
- **Options:** (a) keep them in memory only during the import; (b) store each page image in the `blobs` store, linked to the plan version.
- **Decision:** (b). Deleting the draft deletes its images. As DL-60 says, they are not in the backup yet; "delete all data" removes them.
- **Why:** a review can take a while, and the images are the only way to check a doubtful line against the source.
- **Trade-off:** about 0.5–1 MB per page on the device. A restored backup has the plan but not its page images.
- **In one sentence:** "The original pages stay next to the draft until it is deleted, so every doubtful line can be checked against the file."
- **Status:** decided (2026-12-15). **Links:** IMP-5, IMP-10, DL-60.

<a id="dl-68"></a>
## DL-68 Lines the import left out are shown, but not stored
- **Problem:** the parser leaves out lines it judges not to be part of the plan (contact details, repeated page headers, English logo text). The user should see them, in case one was a real plan line (IMP-5).
- **Options:** (a) store them with the version (a schema change, and they would enter backups); (b) show them on the review screen right after the import only.
- **Decision:** (b). After a reload the list is gone, but the page images (DL-67) still show everything in the file.
- **Why:** they matter once, at the first review; storing contact details from the PDF has no later use and adds personal data to backups.
- **Trade-off:** a review continued later does not show the list.
- **In one sentence:** "What the import skipped is shown once for checking, and not kept."
- **Status:** decided (2026-12-15). **Links:** IMP-5, privacy rules.

<a id="dl-69"></a>
## DL-69 Editing a plan that is already in force
- **Problem:** a final version never changes (PLN-3), but the owner will want to fix a mistake found after activation.
- **Decision:** "Edit plan" makes a draft copy (PLN-15) and opens it in the same review screen. If the plan already has an open draft, that draft opens instead of a second copy. The old version stays in force until the copy is activated.
- **Why:** past days keep pointing to the version they were logged with, and two drafts of one plan would only confuse.
- **In one sentence:** "To change an active plan you edit a copy; the old one stays until the copy is activated."
- **Status:** decided (2026-12-15). **Links:** PLN-3, PLN-15.

<a id="dl-70"></a>
## DL-70 OCR text is untrusted input
- **Problem:** the parser looked words up in plain JavaScript objects (weekday names, number words). A word such as `constructor` in the OCR text would have found a built-in property instead of nothing.
- **Decision:** lookups use own keys only (`Object.hasOwn`), and a test feeds such words in. The parser never runs or stores code from the text; the review screen shows the text as text.
- **In one sentence:** "Text read from a PDF is treated like any outside input, even when it comes from our own OCR."
- **Status:** solved (2026-12-15). **Links:** T7, IMP-1.

<a id="dl-71"></a>
## DL-71 Transactions could close before the use case finished (Dexie)
- **Problem:** in the browser check of the PDF import, the draft and its page images were saved, but the save then failed with `PrematureCommitError` and the screen stayed on "saving". All unit tests had passed.
- **Cause (verified in Dexie's code):** Dexie keeps a transaction open across native `await`s only when the function given to `db.transaction` is itself an `async` function (it checks the function's type). Our unit of work passed a plain arrow, `() => work(repos)`. With small writes the transaction happened to still be open when the use case finished. The large page images made the timing visible. The tests use an in-memory database (and fake-indexeddb for the contract tests), whose timing differs from the browser's, so they could not show it.
- **Options:** (a) make the scope functions `async`, as Dexie requires; (b) save the page images in a separate transaction; (c) avoid `await` inside transactions.
- **Decision:** (a), one line in `dexieUnitOfWork`, with a comment. Verified in headless Edge: import → review screen in 2.6 s, then activation.
- **Why:** it fixes the cause for every use case, not only import. Before the fix, onboarding, settings and backup worked only because their writes were small.
- **Trade-off:** none known. The lesson stays: storage changes need one check in a real browser, not only in tests.
- **In one sentence:** "The database closed the transaction too early because we did not tell it our code was asynchronous; it only showed up with big files, in a real browser."
- **Status:** solved (2026-12-15). **Links:** NFR-5, ADR 0007, DL-56.

<a id="dl-72"></a>
## DL-72 An amount from the wrong alternative was copied to an item without one
- **Problem:** in the owner's first import of her real plan, one line had three alternatives: an amount in grams with a first food, an amount in spoons with a second food, and a third food with no amount (shape `N גר A / N כף B / C`). The parser gave C the grams of A. The dietitian meant the spoons of B. Found by the owner on the iPhone; the rest of the plan looked right to her.
- **Cause:** an alternative without an amount always took the amount of the **first** alternative. That rule came from lines like "150 g chicken / turkey" (research §2), where the first and the nearest amount are the same.
- **Options:** (a) take the nearest amount before it; (b) take no amount and mark the item "missing"; (c) keep the first amount.
- **Decision:** (a). The copied amount is still marked "check", with the source line next to it, as before.
- **Why:** it reads the line the way a person does: the amount that comes right before an item applies to it. For the "150 g chicken / turkey" lines nothing changes. (b) would make the owner type amounts the plan already gives.
- **Trade-off:** it is still a guess. A plan where the amount at the start applies to all later items, even after another amount, would now get the wrong one. The "check" flag shows it in the review either way.
- **In one sentence:** "An item without an amount now takes the amount just before it in the line, not the first one, and stays marked for checking."
- **Status:** fixed (2026-12-15), checked on the structure of the owner's real line (shape only) and with a synthetic test. **Links:** IMP-4, IMP-11, DL-65.

<a id="dl-73"></a>
## DL-73 Deleting drafts and plans
- **Problem:** the owner imported the same PDF twice by mistake and could not delete the extra copy. A draft could only be deleted at the bottom of its long review page, the drafts list had no delete, and a plan in force could not be deleted at all.
- **Options:** (a) delete drafts only, and replace a plan in force by importing a new one; (b) delete drafts and plans, with confirmation; (c) hide plans instead of deleting them.
- **Decision:** (b), the owner's choice. Every draft in the list has a delete button and shows when it was made, so two imports of the same file can be told apart. The plan in force has "delete plan". Both ask for confirmation. Deleting a plan deletes its versions, its open edit and its page images.
- **What applies after deleting the plan in force:** the activation timeline is kept, and a deleted plan is skipped in it. So the plan that was in force before it applies again, and if there was none, no plan is in force. The confirmation says so.
- **Why:** deleting is what she expected, and nothing depends on a plan yet: there is no daily logging. Skipping deleted plans in the timeline keeps the rule "which plan was in force on a day" in one place.
- **Trade-off:** logged days point at plan versions. Since part 6 this is safe: a diary entry is a snapshot (food name, planned and actual amount), so deleting a plan keeps what was logged; such entries show under "also logged" and can be removed (DL-75). Deletion is soft (`deletedAt`), as for other records.
- **In one sentence:** "Drafts and plans can be deleted with confirmation; if the deleted plan was in force, the one before it comes back."
- **Status:** decided and built (2026-12-15). **Links:** PLN-6, PLN-15, DAT-4, DL-69, DL-74.

<a id="dl-74"></a>
## DL-74 After import: a review screen, or straight to the menu
- **Problem:** after her first real import the owner said quantities should be easy to fix by hand, and asked whether the review step is needed at all, or whether the import could land on the menu, where she can edit and add. The review screen did allow editing amounts, but behind a collapsed "amount: …" line on each card, and the page was a long list of cards that did not look like her plan.
- **Options:** (a) keep the review screen and make editing visible; (b) one screen that looks like the menu, for drafts and for the plan in force, where tapping an item opens its editor; (c) activate right after import and fix things in the menu.
- **Decision:** (b), the owner's choice. A draft is shown as the menu it will be. Flagged items carry "missing" or "check", and "next item" opens them one by one. Tapping any item opens its editor under it, with the amount editor open. Day types, meals and the plan name have their own edit buttons. On the plan in force, tapping an item opens the same editor on a copy (DL-69): "save changes" puts it in force, "discard changes" drops it.
- **Why:** it is the screen she will use every day, so there is one place to learn. A plan with "missing" items still cannot be activated (IMP-6), so (c) would have put wrong amounts straight into the checklist.
- **Trade-off:** editing the plan in force goes through a copy. Saving starts a new version from today, which is right for history but is one more idea to explain. The old review address redirects to the new one.
- **In one sentence:** "There is no separate review screen any more: the import opens the plan itself, with the doubtful items marked, and tapping any item edits it."
- **Status:** decided and built (2026-12-15); verified in headless Edge at iPhone size. **Links:** IMP-5, IMP-6, PLN-1, PLN-12, PLN-15, DL-65, DL-69.

<a id="dl-75"></a>
## DL-75 What the first Today checklist does, and what waits for the food catalogue
- **Problem:** the checklist (part 6) has many requirements (CHK-1…CHK-15), and several need the food catalogue (part 7): substitutions, unplanned foods, calories. The owner wants to start using the app now.
- **Options:** (a) build all of CHK-* at once, with stand-ins for the catalogue; (b) a first slice that covers a normal day by the plan, and add the rest with the catalogue; (c) wait for the catalogue.
- **Decision:** (b). Built: the day's meals from the plan in force, one tap per option, "choose one" items, − / + on amounts in the plan's own unit, skipped and eaten-out meals, meal states, earlier days. Waiting for part 7: substitutions (CHK-4), unplanned foods (CHK-5), the actual product for "a portion of" items (CHK-13), calories and macros. Notes (CHK-9), "day fully logged" (CHK-12) and changing an amount by a fraction (CHK-3) come with the history screen.
- **Smaller choices inside the slice:**
  - "Skipped" and "eaten out" show only while nothing in the meal is checked, so a meal is never both eaten and skipped.
  - − / + only on options with one part. An option with several parts ("bread + cheese") is a checkbox only, since a row cannot hold two steppers well.
  - Entries point at the plan by keys, which stay the same in an edited copy (DL-31), so checkmarks survive a plan edit. Entries the current plan no longer shows, e.g. after the plan was deleted (DL-73), are listed under "also logged" and can be removed.
  - Earlier days can be filled in; future days cannot. A day before the first plan has no checklist.
  - Hebrew unit words agree with the number on screen ("1 פרוסה", "3 פרוסות"); the stored amount keeps the plan's word.
- **Why:** a normal day by the plan is most days, and it works without nutrient data. Stand-ins for the catalogue would be thrown away in part 7.
- **Trade-off:** until part 7 the day shows no calories, and anything outside the plan cannot be logged yet.
- **In one sentence:** "The first checklist covers a normal day by the plan; anything that needs food data waits for the catalogue."
- **Status:** decided and built (2026-12-15); verified in headless Edge at iPhone size, including a reload. **Links:** CHK-1…CHK-15, PLN-14, NUT-6, DL-31, DL-52, DL-54, DL-73.

<a id="dl-76"></a>
## DL-76 When a logged amount counts as a change from the plan
- **Problem:** the owner wants a changed amount to stand out: if the plan says 100 g and she took 150 g, the 150 should be red, next to the plan's 100. For an exact amount that is clear. For "3–4 tablespoons" or "at least 3", logging 4 is not a change, but its text differs from the plan's text.
- **Options:** (a) any logged amount whose text differs from the plan's; (b) only an amount outside what the plan allows: below the lower number or above the upper one; (c) every amount changed with − / +.
- **Decision:** (b). The amount is red and bold, and "plan: 100 g" is written next to it in grey. Inside a range or a bound nothing is marked.
- **Why:** it marks real departures from the plan, so red keeps its meaning. Writing the plan's amount next to it means colour is not the only sign (accessibility).
- **Trade-off:** a range logged at its top end is not flagged, even if she meant to stay at the bottom.
- **In one sentence:** "An amount outside what the plan allows is shown in red, with the plan's amount next to it; inside a range it is not a change."
- **Status:** decided and built (2026-12-15). **Links:** CHK-8, CHK-15, DL-52, DL-54, DL-75.

<a id="dl-77"></a>
## DL-77 A generic item explained by a list footnote ("cooked legumes = …")
- **Problem:** a plan item can name a group ("cooked legumes**") that a footnote lists ("** cooked legumes = item, item (N), …"). The owner wants each listed food as its own option. In her real plan OCR dropped the asterisks on the item, so the footnote was not tied to anything and ended up among the general instructions.
- **Options:** (a) tie a footnote to an item only by its asterisks; (b) also guess the tie from the words the item and the footnote's term share; (c) no automatic split, only a button in the item's editor.
- **Decision:** (b) plus (c). Tied by asterisks: split, and the items are taken as read. Tied by shared words: split only if every item the footnote fits has the same food (otherwise the guess is not made), and each new option is marked "check". Each new option keeps the item's amount and limits. The footnote stays in the plan's instructions as a rule. In the editor, an item whose food shares words with a list in the instructions shows "split by the note …", which also works on a plan imported earlier. ")3(" from right-to-left OCR is mended to "(3)"; an item with an unclosed bracket is marked "check".
- **Why:** losing the asterisks is common in OCR, and the owner's plan is the case that matters. Marking guessed splits keeps a wrong guess visible, and the "same food everywhere" rule stops a footnote from splitting unrelated items.
- **Trade-off:** a guessed split adds several "check" marks to confirm. A word-based guess could split the wrong item; it is marked, and the options can be deleted.
- **In one sentence:** "A group like 'cooked legumes' becomes one option per food listed in its footnote, even when OCR lost the asterisk; a guessed split is marked for checking."
- **Status:** decided and built (2026-12-15). On the owner's PDF (checked locally, structure only), the item became 7 options in both day types. **Links:** IMP-4, IMP-6, IMP-11, DL-78.

<a id="dl-78"></a>
## DL-78 Fixing the same item twice: the regular day and Friday
- **Problem:** the plan's Friday section repeats most of the week's meals and differs mainly at dinner, so after an import every fix had to be made twice. On the owner's PDF, 26 of the 41 options of the regular day have an identical twin on Friday.
- **Options:** (a) one Friday template that only overrides dinner and borrows the rest; (b) keep full templates, and apply an edit to the identical item on the other day types; (c) leave it.
- **Decision:** (b). A twin is an option with the same content (food, amount, limits, notes, flags) in a meal of the same name on another day type. Edits, "this is right", deleting, splitting and separating apply to the twins too. The editor says so with a ticked box ("same change in: Friday"), which can be unticked to change one day only.
- **Why:** (a) changes the plan model and the checklist for one plan's layout, and breaks when Friday really differs. (b) keeps each day type complete and works for any repeated section.
- **Trade-off:** twins are found by equal content, so once two copies differ they are edited apart. Adding an option to an item is not copied.
- **In one sentence:** "A fix on the regular day is made on the same item on Friday too, unless the box is unticked."
- **Status:** decided and built (2026-12-15). **Links:** PLN-10, IMP-6, DL-74.

<a id="dl-79"></a>
## DL-79 "Cottage + vegetables": one portion, or a portion plus an item
- **Problem:** a plan line like "1 cup cottage + vegetables" was read as one option with two parts. The vegetables have no amount, so the option was "missing" and blocked activation. The owner says the vegetables come on top of the protein portion of that meal.
- **Options:** (a) keep composites and ask for an amount; (b) at import, take a "+ part" that has no amount out into an item of its own; (c) leave the import as is, with a button to separate a part.
- **Decision:** (b) plus (c). At import, such a part becomes its own item right after, with "no amount stated", marked "check". If the meal already has that food as an item, it is not added twice. The editor has "separate item" on every part of a composite option.
- **Why:** "+ vegetables" with no amount is how plans add free foods to a meal, and the button covers any case the rule gets wrong.
- **Trade-off:** a "+ part" that really belongs to the portion becomes an item of its own; it is marked, and can be deleted.
- **In one sentence:** "A '+ vegetables' with no amount becomes its own item in the meal, not part of the portion."
- **Status:** decided and built (2026-12-15). **Links:** PLN-14, IMP-4, IMP-6, DL-77.

<a id="dl-80"></a>
## DL-80 How a refused activation says what is wrong
- **Problem:** activation was refused with a full list of problems, each with its place ("Day › Meal › item: …"). The owner found it too long: a short line is enough, with the places to fix marked in red.
- **Options:** (a) keep the list; (b) one line, and red marks on the menu; (c) one line, red marks, and a short reason at each mark.
- **Decision:** (c). One line ("fix or confirm what is marked in red") and a "go to the next one" button. Each blocking place (item, meal, day type, the weekdays line) is outlined in red with a few words ("food name missing"). The marks follow the edits and go when fixed. Items marked "check" do not block, so they are not red.
- **Why:** the reason sits where it is fixed, and words next to the colour keep it readable for people who do not see red (accessibility).
- **Trade-off:** problems on another day type are seen when its chip (also red) is opened.
- **In one sentence:** "A refused activation says one line; what blocks it is red in the menu, with a few words at each place."
- **Status:** decided and built (2026-12-15). **Links:** IMP-6, DL-74.

<a id="dl-81"></a>
## DL-81 "Choose one" after the portion is logged: swap, block, or extra
- **Problem:** in a "choose one" item, ticking a second option removed the first. The owner wants it clear that the portion is done: once one option is ticked, the others should look used up, but still be possible when she eats more than the plan.
- **Options:** (a) keep the swap; (b) block the other options; (c) grey them, and log a tap on one as an extra on top of the plan.
- **Decision:** (c). The other options of the item get a light grey row. Tapping one logs it as well, marked in red "beyond the plan: this item's portion is already ticked". A swap is untick, then tick. Which options are the portion is derived from the order they were logged, so no new data is stored.
- **Why:** blocking would hide real eating, and the swap silently removed a logged food.
- **Trade-off:** fixing a wrong tap is two taps instead of one.
- **In one sentence:** "Once a 'choose one' item is ticked, its other options turn grey; ticking one anyway logs it as an extra, marked in red."
- **Status:** decided and built (2026-12-15); verified in headless Edge at iPhone size. **Links:** CHK-2, CHK-8, DL-75, DL-76.

<a id="dl-82"></a>
## DL-82 Products from a label: the first slice of the food catalogue
- **Problem:** the owner wants items sold in bottles or cups (a drink, a dessert, a yogurt) to carry real values: macros per 100 g or 100 ml from the label, and how much one unit is (a 250 ml or 375 ml bottle, a cup). The values should be calculated by themselves, and the default product should be changeable. The catalogue was planned for part 7 with a bundled reference dataset (ADR 0005), which is a larger job.
- **Options:** (a) wait for the whole catalogue; (b) build label entry first (NUT-7), on the planned `Food` and `NutritionProfile` model, and link products to plan items; (c) store values on the plan item itself.
- **Decision:** (b). In the item editor, "enter values from the label" saves a product: name, values per 100 g or per 100 ml (calories required, protein, carbohydrate and fat optional; an empty value is unknown, not 0), and one unit with its size. The part of the plan item is linked to it; another saved product can be chosen instead, or the link removed. Editing the values is a new profile version (NUT-10). Logging a linked item on Today stores its calories and macros in the entry as a snapshot, and Today shows the day's calories and protein ("at least" while some items have no values).
- **Data model change:** `householdUnits: [{ id, label, grams }]` became `servings: [{ label, amount }]`, with `amount` in the profile's basis unit, because a drink's unit is in millilitres, not grams. A unit word in the plan ("בקבוקים") matches a serving by its singular or plural form, and "1 unit" means the product's only serving. Nothing else is guessed (NUT-4).
- **Why:** the planned model already fits; values on the plan item (c) would be lost on the next plan and could not be shared between items.
- **Trade-off:** a mixed drink (powder + soy milk + water) is entered as an item with several parts, each with its product, or as one product with values the owner works out. No search yet: products are listed by name.
- **In one sentence:** "A product's label values and unit size are typed in once, linked to the plan item, and the app works out what each portion and each day comes to."
- **Status:** decided and built (2026-12-15). **Links:** NUT-1, NUT-4, NUT-6, NUT-7, NUT-10, NFR-6, CHK-13, ADR 0005, DL-28.

<a id="dl-83"></a>
## DL-83 Per-portion limits: checked, and "preferably" is not a rule
- **Problem:** the plan allows an item "up to N kcal per portion", and the owner adds "preferably at least N g protein". With product values these limits can be checked, but a wish is not the same as a rule.
- **Options:** (a) keep limits as text; (b) check them against the linked product, with "preferably" as a softer kind; (c) block a product that breaks a limit.
- **Decision:** (b). A new limit kind, "at least N g protein", has a "preferably" flag. The import reads "(preferably) at least N g protein". The item editor shows what one portion comes to and, for each limit, "kept", "over", "below" or "not known yet" (when a part has no values), and lets the owner set both limits.
- **Why:** she decides; the app shows the facts. Blocking (c) would stop her from logging what she ate.
- **Trade-off:** the check is per portion as planned; on Today a changed amount is shown in red (DL-76) but not checked against the limit yet.
- **In one sentence:** "The item editor checks one portion against 'up to N kcal' and '(preferably) at least N g protein' and says kept, over or below."
- **Status:** decided and built (2026-12-15). **Links:** PLN-13, DL-82.

<a id="dl-84"></a>
## DL-84 Amounts the import got wrong, and typing an amount by hand
- **Problem:** after the second import the owner found three things. Two items defined by a calorie cap showed "1 cup", taken from the item before them on the line, and the amount was hard to fix: the amount editor needed a kind, a number, a unit and a word, in that order. The items of a footnote list carried numbers in brackets she does not need, and one had a bracket left open.
- **Options:** for the amount, (a) fix the inheritance only, (b) also add one text field that reads the amount the way the plan writes it. For the list, (a) keep the brackets for her to delete, (b) drop number-only brackets and balance the rest.
- **Decision:** (b) for both. An item with its own calorie cap and no amount gets "1 unit" (marked for checking) and does not pass its unit on. Containers are units: bottle, can, bag, pack, portion, scoop. The amount editor starts with "Amount": "1 בקבוק", "150 גרם", "2-3 כפות", "חופשי"; the step-by-step fields are under "more options". In list footnotes, a bracket holding only a number is dropped, a bracket left open is closed, and a stray closing bracket goes.
- **Why:** writing the amount as the plan does is what she already knows; the same reader as the import keeps both consistent.
- **Trade-off:** a number in brackets that meant something (e.g. a fat percentage written without "%") is dropped from the list; the original line is still in the plan's instructions.
- **In one sentence:** "A calorie-capped item counts as one unit, an amount can be typed as '1 בקבוק', and numbers in brackets are dropped from footnote lists."
- **Status:** decided and built (2026-12-15); checked on the owner's PDF locally (structure only). **Links:** IMP-4, IMP-11, PLN-12, DL-72, DL-77.

<a id="dl-85"></a>
## DL-85 OCR misreads in a small-print footnote
- **Problem:** the owner reports many reading errors in the foods of a list footnote. The footnote is printed smaller than the menu lines and seems to continue on another line (its last item is cut off).
- **Options:** (a) fix by hand in the editor, once (twins on Friday follow, DL-78); (b) a third OCR pass that reads low-confidence lines again, enlarged; (c) let the owner type the list.
- **Decision:** (a) for now. (b) needs a measurement on real pages first (word confidence before and after enlarging), as in Phase 2, before it goes into the app.
- **Why:** a change to OCR without a measurement may make other lines worse.
- **Trade-off:** seven words to fix by hand after an import.
- **In one sentence:** "Small-print footnotes are read less well; for now they are fixed by hand, and a magnified second reading will be measured before it is added."
- **Status:** open (2026-12-15). **Links:** ADR 0004, IMP-4, DL-20, DL-77.

<a id="dl-86"></a>
## DL-86 Shipping the national food database: a committed snapshot
- **Problem:** the app needs the national nutrition database offline (ADR 0005). The build could download it each time, or the downloaded file could be kept in the repository. The data.gov.il terms had not been checked yet.
- **Options:** (a) download in every build and in CI; (b) a script run by hand that writes a pruned file, committed; (c) copy foods into IndexedDB on first start.
- **Decision:** (b). `tools/build-foods.mjs` reads the three tables through the portal's API (foods, unit names, grams per unit) and writes `public/foods/tzameret.json`: per food its code, Hebrew and English names, calories, protein, carbohydrate, fat and fibre per 100 g, a state read from the name (DL-87) and its household units in grams; one food per line. The service worker installs it (~0.2 MB compressed), and it is read only on the first search. A food is copied into the user's own data when first linked (DL-28). The terms were checked first: commercial use and redistribution are allowed with credit to the source and no implied endorsement; the credit is under the search results, on a linked food, and in Settings → About, with a line saying the state has not endorsed the app.
- **Why:** builds and CI do not depend on a government portal being up or unchanged; a new edition is a reviewable diff; the app stays offline and private (nothing about searches leaves the phone).
- **Trade-off:** ~0.7 MB in the repository; updates need someone to run the script (the portal's last change was in 2023).
- **In one sentence:** "The national food database is downloaded by a script, kept in the repository as a small file, installed with the app and searched on the phone."
- **Status:** decided and built (2026-12-15). **Links:** NUT-8, ADR 0005, DL-6, DL-28.

<a id="dl-87"></a>
## DL-87 Weights before cooking in search: last and warned, not hidden
- **Problem:** NUT-5 says the matcher hides raw and dry profiles, because the plan's amounts are after cooking. In the database, "not cooked" marks raw meat and grains, but also frozen vegetables; "dry" marks dry pasta and also oats, which are weighed dry. Hiding them would hide foods the owner eats as weighed.
- **Options:** (a) hide what the name marks as not cooked or dry; (b) show them last, with a "before cooking" badge, and a warning when one is linked; (c) treat every food the same.
- **Decision:** (b). The build marks a food "raw" when a part of its name is "לא מבושל"/"לא אפוי", "dry" when it is "יבש" without a cooking word, "cooked" with a cooking word, and otherwise "as sold". Raw vegetables ("חי") stay as sold: they are eaten that way. Search ranks raw and dry after everything else; a linked one shows a red note that the plan's amounts are after cooking.
- **Why:** a 3× error must be visible (DL-7), but hiding real choices is worse than warning about them.
- **Trade-off:** the state is read from names, so a few foods may be marked wrongly; the badge and the note make that visible.
- **In one sentence:** "Raw and dry weights come last in search and are flagged, instead of disappearing."
- **Status:** decided and built (2026-12-15); NUT-5 updated. **Links:** NUT-5, DL-7, DL-86.

<a id="dl-88"></a>
## DL-88 "A slice" when the database only knows thin, medium and thick slices
- **Problem:** the plan says "1 slice" but the database gives the weight of "thin slice", "medium slice" and "thick slice" (or only one of them). Without a match the portion stays unknown.
- **Options:** (a) leave it unknown and ask for grams; (b) take the medium size, or the only size there is, and show which one was used; (c) ask each time.
- **Decision:** (b). A plain unit word matches itself first; otherwise a size of it: "medium" when there is one, or the single size listed. The item editor says what was counted ("'פרוסה' counted as thick slice = 46 g"). With two sizes and no medium one, it stays unknown.
- **Why:** NUT-4 forbids a silent conversion; a visible one that the owner can change (by writing grams) is useful and honest.
- **Trade-off:** a medium slice may not be her slice; the line under the item shows it so she can correct it.
- **In one sentence:** "'A slice' counts as the medium slice of that food, and the screen says so."
- **Status:** decided and built (2026-12-15). **Links:** NUT-4, DL-82.

<a id="dl-89"></a>
## DL-89 Water moved up, and what "−" removes
- **Problem:** the owner looked for the water glasses on Today and they were not there: water was step 10 of the build order, after history, summaries and body measurements. Also, "−" next to the glass needs a rule when the day has drinks of different sizes.
- **Options:** for the order, (a) keep it; (b) build water now, before the rest of the food catalogue. For "−", (a) remove the last drink; (b) remove the last drink of the usual glass size, else the last drink.
- **Decision:** (b) for both. Water is on Today above the meals: a glass icon adds a glass of the size in settings, "−" asks "remove one glass?" and removes the last glass of that size, the total is in litres and, with a daily target set in Settings, "X of Y litres" with a bar. Under "drinks today" each drink can be changed or deleted, and another amount (e.g. a 500 ml bottle) added. An earlier day shown on Today gets its own drinks. Coffee stays in step 10.
- **Why:** it is small, used every day, and the owner expected it. A typed bottle should not disappear because "−" was meant for a glass.
- **Trade-off:** the rest of the food catalogue (substitutions, unplanned foods) waits a little longer.
- **In one sentence:** "Water came forward because it is small and daily; '−' takes away a glass, not the bottle typed in after it."
- **Status:** decided by the owner and built (2026-12-15). **Links:** HYD-1…HYD-3, DL-48, DL-65.

<a id="dl-90"></a>
## DL-90 Foods outside the plan on Today: instead, added, outside meals
- **Problem:** Today could only tick the plan's options. Eating something else instead of an item (CHK-4), adding a food to a meal or eating between meals (CHK-5) had no place, so those calories were missing.
- **Options:** (a) one "add food" button per day; (b) three places that say what the food is: "I ate something else" under an item, "+ add a food to the meal" under a meal, and an "outside meals" card; (c) free text only.
- **Decision:** (b). Each opens the food search (the user's foods and the national database, DL-86), then the amount, typed as the plan writes amounts ("150 גרם", "1 כוס"), with what it comes to before adding. The default amount is "1 <unit>" for a unit the food knows (a plain word, so "1 יחידה" for a food known in small, medium and large, counted as medium and said on screen, DL-88), else "100 גרם". A food eaten instead is a `substitution` entry pointing at the item (a component reference with no option); it makes the item done and greys its options (an option ticked after it is an extra, DL-81). A food added to a meal is `unplanned` with the meal; a snack is `unplanned` with no plan reference, and needs no plan. Each row shows the food, amount and calories, with "change amount" and "delete". Entries keep their nutrients as a snapshot (NFR-6).
- **Why:** where the food goes matters: a substitution completes an item, an addition does not; the calories count in the day either way.
- **Trade-off:** a food not in either list needs its label saved first, from the plan item editor; a link to the label form on Today can come later. "I ate something else" adds a small link under each item that is not done.
- **In one sentence:** "On Today, a food can be eaten instead of an item, added to a meal, or eaten outside meals, from the same search, with its calories."
- **Status:** decided and built (2026-12-15); the link under an item became "+ new alternative", with "just this once" as the substitution here (owner, DL-91). **Links:** CHK-4, CHK-5, CHK-10, DL-81, DL-86, DL-88, DL-91.

<a id="dl-91"></a>
## DL-91 Growing the menu from Today: alternatives per item, of the same calories, and a picker
- **Problem:** the owner wants to grow her menu over time with alternatives that fit, without uploading a new PDF for every change. An alternative belongs to one part of a meal (a carb for a carb, a protein for a protein), not to the whole meal, and in principle it goes in only if it has the same calories. With alternatives added, an item's options would make long lists on Today, so she also asked for one row per part of a meal with a pick-from-a-list that can be added to.
- **Options:** for keeping alternatives: (a) one-time substitutions only (DL-90), nothing kept; (b) a separate store of alternatives next to the plan; (c) **the alternative becomes an option of the item in a new plan version**. For the amount: (i) typed by hand; (ii) **the amount with the same calories as the item's option, worked out, with typing kept**; (iii) refuse any amount that is not equivalent. For the scope: per item now, or per kind of part (carb, protein) across meals. For Today: all options listed, or **one row with a picker**.
- **Decision:** (c), (ii), per item, and the picker.
  - "+ new alternative" under an item opens the food search. The amount starts at the amount with the calories of the item's first option of the plan whose calories are known (every part linked to a food with values), else the item's "up to N kcal", and only then an alternative the user added earlier (so one alternative that was not equivalent does not move the measure), rounded to 5 g or ml (1 under 20; rounded down under a cap, so it stays within it); it says what it is measured against. If nothing is known, the amount is typed by hand, and the screen says a linked product gives a suggestion. A typed amount more than 10% away (or over the cap) shows "not equivalent: X kcal instead of Y", without refusing.
  - "Add to the menu" makes a new final version that copies the one in force, with the food as a new option at the end of the item, marked as added by the user with the day; it is in force from the day shown, and keys stay, so what is logged keeps its place (DL-31). The same item on the other day types (a meal of the same name with the same options, as in DL-78) gets it too, and so does an open draft of the plan, so activating that draft later keeps it. "Also tick it as eaten" (on by default) logs it right away. "Just this once" is the one-time substitution of DL-90. A day under an older plan than today's can only use "just this once".
  - On Today, a "choose one" item with several options is one row: the checkbox, a picker with the plan's options and the user's own (marked "added by you"), and − / + where the amount has them. The picker starts at the option logged last for that item in the past two weeks. Once something is logged, the logged rows show, and "swap or add" opens the full list for a swap or an extra (DL-81). Other items ("free", "choose n", or one option) still list their options. The plan screen marks the user's options too.
- **Why:** an option in a plan version is what Today, the plan screen, the editor and the backup already understand, so nothing new has to be kept in step; versions keep history (PLN-3). Working the amount out is what "the same calories" means in practice, and keeping it editable leaves the last word to the user. The part types (carb, protein) are not set by the import yet, so alternatives per kind across meals would guess.
- **Trade-off:** every alternative kept is a new plan version (cheap, and it shows in history). An item with no known calories gets no suggestion until one of its options is linked to a product. An alternative added on Sunday's lunch reaches Friday's lunch only if both have the same options. Removing an alternative goes through the plan editor (edit a copy, delete the option, save).
- **In one sentence:** "A new alternative is added to one part of a meal at the same calories as the plan's option, kept in the menu as a new version, and picked from a list on Today."
- **Status:** decided by the owner and built (2026-12-15); refined the next day by DL-92 (matched by the kind of part, listed like the plan's own options, the same picker for every item). Open: alternatives per kind of part across meals; a suggestion in the food's own units (2 slices) next to grams. **Links:** CHK-2, CHK-4, PLN-3, PLN-15, PLN-16, CHK-16, DL-31, DL-78, DL-81, DL-90.

<a id="dl-92"></a>
## DL-92 An alternative matched by the kind of part (carb, protein …), listed like the plan's own, the same picker for every item
- **Problem:** after trying DL-91, the owner asked for three changes. An alternative must also match the kind of part it replaces (carb for carb, protein for protein), not only the calories. Once added, it must show in the list exactly like the plan's other options. And every item should look the same: some were a picker and some a plain list ("why is one a list of options and another just boxes?").
- **Options:** for the match: (a) calories only (DL-91); (b) **the kind's own nutrient** (a carb by its carbohydrate, a protein by its protein, a fat by its fat) with the calories shown next to it; (c) both at once, refusing when either is off. For the kind: (i) the user picks it every time; (ii) **inferred, shown and changeable, then kept on the item**. For the look: keep the "added by you" mark, or none on Today. For the picker: only on "choose one" items with several options, or **on every item**.
- **Decision:** (b), (ii), no mark on Today, and the picker on every item.
  - The alternative panel shows "kind of item": carb, protein, fat, vegetable, other (by calories). It starts at the kind set on the item, else the kind most of its options are: a linked food by its values (half or more of the calories from carbohydrate is a carb, a quarter or more from protein is a protein, half or more from fat is a fat, under 40 kcal per 100 g is a vegetable), else by common words in the line ("bread", "chicken", "tahini", "salad"); a tie tells nothing, so "other". The kind chosen is kept on the item with the alternative.
  - A carb is matched by carbohydrate, a protein by protein, a fat by fat, a vegetable and "other" by calories. If the plan's option does not have that nutrient (not linked, or an "up to N kcal" only), calories are used. The panel says what it compares with ("2 slices of bread (30 g carbs · 160 kcal)") and what the typed amount comes to. More than 10% apart in the kind's nutrient says "not equivalent"; calories more than 20% apart are said too; a food that is mainly another kind ("this food is mainly carb, and the item is protein") is said, not refused.
  - The name in the menu starts as the database name up to its first comma ("אורז לבן" for "אורז לבן, מבושל, …"), and can be changed. On Today the user's options show and list exactly like the plan's; the plan screen still marks them, so the owner can tell what she added.
  - Every item is one row: the checkbox, the option's text, "options (n) ▾" and − / + where the amount has them; an item with one option shows "options (1)", and grows when alternatives are added. Once something is logged, "swap or add" (on items with several options) shows them all.
- **Why:** dietitians build "choose one" lines as exchanges of the same kind, so matching the kind's nutrient is what makes an alternative fit, and the calories next to it keep the day's total in view. Inferring the kind saves a choice each time, and showing it lets the owner fix a wrong guess once. One look for every item is easier to learn.
- **Trade-off:** the word lists are short and Hebrew only; an unknown line leaves the kind as "other" until chosen. A matched carb may come with different calories (said on screen). An amount of 1,000 or more is written without a separator in the field so it reads back.
- **In one sentence:** "An alternative is matched by what its part is about (carbs for a carb, protein for a protein), keeps a short name, and lists like any other option, in the same picker on every item."
- **Status:** decided by the owner and built (2026-12-16); the picker became the item's own list with a search, and an item with one option has none (DL-94). **Links:** PLN-16, CHK-16, DL-78, DL-81, DL-91, DL-94.

<a id="dl-93"></a>
## DL-93 Calories and macros at the top of Today, with targets as a number or a range
- **Problem:** the owner asked for the macro tracking. Today only showed "so far: X kcal · Y g protein". She has one number for calories and an acceptable range for protein from her dietitian (not in the PDF, DL-8), and wants the tracking at the top of Today.
- **Options:** for the place: the top of Today, or a separate screen. For keeping the targets: inside the plan version (DL-32), or a timeline of their own. For a new plan from a new PDF, which has no targets: start without, or keep the ones in force.
- **Decision:** a "calories and macros" card at the top of Today, with targets kept in the plan version as DL-32 decided, and carried over to a new plan that has none.
  - A row each for calories, protein, carbs and fat (fibre too when it has a target): what the day's entries add up to ("at least" when some have no values, NUT-6). With a target: a bar (the range as a band, the number as a mark, the bar red when over), the target ("target 1,800", "range 90–110", "at least", "up to") and where the day is: "1,620 left", "60 short of the range", "in range ✓", "over the range by 5". The source is labelled ("manual targets", DSH-3).
  - "Set targets" opens fields for each: a number, a range (from–to), or both; empty is no target. A range upside down or a bad number is said at the field. Saving makes a new version with the targets, in force from today (as alternatives do, DL-91): earlier days keep the targets they had, and are not edited from there. An open draft of the plan gets them too.
  - Activating a plan with no targets of its own (a new PDF) keeps the targets in force on its first day, because they come from the dietitian apart from the PDF.
  - Without a plan the card shows the totals and says targets come with a plan.
- **Why:** the top of Today is where she logs, so what is left is seen as she logs. Keeping targets in the plan version means history shows which targets were in force each day, with nothing new to store or back up.
- **Trade-off:** each target change is one more plan version (as DL-32 accepted). The plan-derived range for a nutrient with no target (DSH-3, DSH-6) is not shown yet: it needs the items linked to foods.
- **In one sentence:** "Calories and macros sit at the top of Today, against the dietitian's numbers typed in as one number or a range, kept with the plan from the day they change."
- **Status:** decided by the owner and built (2026-12-16). **Links:** PLN-8, DSH-1…DSH-6, DL-8, DL-32.

<a id="dl-94"></a>
## DL-94 One list for every item, with a search that finds the item's options first and adds new ones
- **Problem:** after DL-92 the owner saw items whose choice still looked different: an item not yet ticked opened the phone's own list, while a ticked one showed "swap or add" with rows. An item with one option still had a list, which has no use. She asked for one format everywhere, no list where there is one option, and a free-text field in every list that searches the database to add a new alternative right there, showing what already exists first.
- **Options:** keep the phone's own list (it cannot hold a text field) and add a search beside it; or **the item's own list**, opened from "options (n)", the same for every item, ticked or not.
- **Decision:** the item's own list.
  - An item with more than one option has "options (n)" on its row. It opens the same list in every state: the options alike (the plan's and the user's own), the current one marked, and a field "search, or a new alternative from the database".
  - Typing filters the item's options first ("in this item's options"), then shows the user's foods, then the national database; a food chosen there opens the new alternative step (kind, amount, name, DL-92) in place.
  - A tap on an option chooses it, or, when the item is ticked, swaps what is logged in one step. Once something is logged, "+ also" next to the others logs one more (an extra past the portion, DL-81), so "swap or add" and its rows are gone.
  - An item with one option has no list; "+ new alternative" stays under it, and it gets a list once it has two.
- **Why:** one list that behaves the same everywhere is easier to learn, and putting the search inside it makes "add something new" part of choosing.
- **Trade-off:** our own list replaces the phone's native one, so it takes room on the screen while open (it closes after a choice). "Just this once" is not offered once the item's portion is logged, since it would turn the portion into an extra.
- **In one sentence:** "Every item with a choice opens the same list, with a search that shows its own options first and adds new foods as alternatives."
- **Status:** decided by the owner and built (2026-12-16). **Links:** CHK-16, PLN-16, DL-81, DL-91, DL-92.

<a id="dl-95"></a>
## DL-95 The product and amount of "a portion of" and "up to N kcal" items
- **Problem:** an item with no amount ("a portion of fish") or capped by calories ("a dessert up to 100 kcal") is logged with nothing to count: the day's calories read "at least", and the cap is never checked. CHK-13 asks for the product and amount when logging, and one tap that keeps the last amount used.
- **Options:** (a) ask before logging (a dialog on the tap); (b) log on the tap as now, then ask under the row; (c) keep it as text.
- **Decision:** (b).
  - The tap still logs at once (DL-40: no dialog), and the question opens under the row: a search (the user's foods first, then the national database, starting from the item's words), then the amount, with the calories it comes to.
  - For a capped item the amount starts at the most that stays within the cap; more is allowed, and said in red, on the row too ("over the plan's N kcal"). Otherwise it starts at the food's unit, or 100 g.
  - "Later" leaves "which product, and how much?" on the row; once saved, the row shows the product and amount with "change".
  - The next tap on the same option, on any day within 60 days, logs the product and amount saved last, so it is one tap again.
  - A product other than the plan's, or in another unit, has no − / +: the steps are in the plan's unit and would not fit; it is changed from its line.
- **Why:** logging stays one tap, which is what the checklist was built around; the question comes when it is fresh, and is asked once per item.
- **Trade-off:** the entry takes the product's name, so the diary says what was eaten; the plan's own words stay in the plan. Unticking and ticking again on the same day forgets what was saved that day (it was removed).
- **In one sentence:** "A 'portion of' or 'up to N kcal' item asks which product and how much right after the tap, suggests an amount within the cap, and remembers it for next time."
- **Status:** decided and built (2026-12-16). **Links:** CHK-13, PLN-13, NUT-4, NFR-6, DL-40, DL-83, DL-96.

<a id="dl-96"></a>
## DL-96 A meal eaten by portion, with no calorie counting
- **Problem:** while CHK-13 was being built, the owner said that the Friday meal is not counted in calories: it is eaten by portion as written. Asking for a product there is noise, and its calories would push the day over a target it is not part of.
- **Options:** (a) a setting per meal in the plan; (b) a setting per day template (all of Friday); (c) read it from the PDF.
- **Decision:** (a). A meal can be marked "by portion, no calorie counting" in the meal editor (a final plan is edited as a copy, as other meal settings are). In such a meal no item asks for a product, rows show no calories, and the day's calories and macros leave its entries out, with a line under the card naming the meal ("not counted here (by portion)").
- **Why:** the owner's Friday section lists all meals, most of them the same as in the week, so only one meal is affected, not the whole day; and the PDF wording for it is not known to be steady enough to read.
- **Trade-off:** a new plan from a new PDF starts without the mark, so it is set again once. Foods added to that meal are left out of the count too.
- **In one sentence:** "A meal can be marked as eaten by portion, and then nothing in it asks for products or counts toward the day's calories."
- **Status:** decided by the owner and built (2026-12-16). **Links:** CHK-13, DSH-1, PLN-11, DL-93, DL-95.

<a id="dl-97"></a>
## DL-97 Remembered food matches: read from earlier plans, not a store of their own
- **Problem:** IMP-7 asks that foods the user linked to plan items be linked again in the next import, so a new PDF from the dietitian does not mean linking every product again. DATA_MODEL planned a `FoodMatchMemory` store (words → food), but nothing writes it yet, and a store of its own would need a repository, both storage adapters, backup checks, and rules for when a link is forgotten.
- **Options:** (a) the planned store, written when a draft is saved or activated; (b) read the memory from the links already in the plan versions, at import time.
- **Decision:** (b).
  - When an import creates its draft, every part with no food gets the food linked last (by the version's time) to the same words in any plan version kept, drafts and deleted plans included; a food deleted since is skipped. Words match whatever their case, quotes, Hebrew points or final letters; nothing else is guessed (no near matches).
  - A plan made by hand is not touched, and a link already there is kept.
  - The imported draft says "foods linked to a product: N", so the links are not a surprise; each can be changed or removed in the item's editor as before.
- **Why:** the links are already the user's confirmed matches (the import never links by itself, IMP-7), and they are already in every backup; nothing new to store, restore or keep consistent.
- **Trade-off:** reading every version on each import is slower with many plans (a handful here). A plan deleted on purpose still lends its links: deleting a plan is not taken as "forget its products". The store declared in schema v1 stays unused. Alternatives added on Today (DL-91), a meal marked "by portion" (DL-96) and the product saved for a "portion of" item (DL-95) are not carried to a new plan yet.
- **In one sentence:** "A new PDF links each food to the product it was linked to in an earlier plan with the same words."
- **Status:** decided and built (2026-12-16); the other items in the trade-off were carried by DL-98, which the owner reversed (DL-99): links stay, nothing else. **Links:** IMP-7, NUT-8, DL-55, DL-65, DL-73, DL-82, DL-98, DL-99.

<a id="dl-98"></a>
## DL-98 A new plan keeps what was added on Today: alternatives, meals by portion, products of a portion
- **Problem:** after DL-97 a new PDF keeps the product links, but not what the owner built on Today: the alternatives she added to items (DL-91), a meal marked "by portion" (DL-96), and the product saved for a "portion of" item (DL-95), which is found by the plan's keys, and a new plan has new keys. Her priority is a new PDF that gives a ready plan (DL-65); the owner chose this as the next step.
- **Options:** for the plan's parts, (a) carry them from the plan in force when an import creates its draft, or (b) let her copy them by hand. For the product of a portion, (a) also match an earlier entry by the words of its part, looked up in the version it was logged under, or (b) start again in the new plan.
- **Decision:** (a) for both.
  - When an import creates its draft, the plan in force today lends: for each new day template, the old one that shares a weekday; in it, the meal of the same name gets the "by portion" mark; an item that shares one of the plan's own options gets the alternatives added to the old item (with their day added and their kind), unless the new item already has the same option.
  - The draft says how many alternatives and meals by portion were carried, next to the number of linked foods (DL-97); all of it can be changed in the editor.
  - One tap on a "portion of" item starts from the product saved last for the same item, or, failing that, for a part with the same words in any plan, within 60 days.
- **Why:** these are her own decisions, made once; a new PDF from the dietitian should not undo them.
- **Trade-off:** an item is recognised only by a shared option of the plan, and a meal only by its name: an item the dietitian rewrote completely gets no alternatives, and a renamed meal loses its mark. The same words in two meals share the product of a portion. Only the plan in force lends, not older plans.
- **In one sentence:** "A new PDF keeps the alternatives, the 'by portion' meals and the portion products already set, wherever the same items and meals are."
- **Status:** built (2026-12-16), then **reversed by the owner the same day (DL-99)**: a new PDF must give exactly its own menu. Only the product of a portion found by words in an earlier plan stays. **Links:** IMP-7, CHK-13, PLN-16, DL-65, DL-91, DL-95, DL-96, DL-97, DL-99.

<a id="dl-99"></a>
## DL-99 A new PDF gives exactly its own menu
- **Problem:** DL-98 carried the alternatives added on Today and the "by portion" mark into the draft of a new import. The owner: a new plan from a new PDF must be exactly what the PDF says, with nothing she added herself and nothing from the plan before; what she added may stay in a general bank, to add again later if she wants.
- **Options:** (a) keep carrying, with a switch; (b) carry nothing into the menu, and keep the added foods available.
- **Decision:** (b). An import adds nothing to the menu from the plan before: no alternatives, no "by portion" mark (set again in the meal editor, DL-96). What stays, because it is not part of the menu:
  - product links to the same words (DL-97): they give values, not items;
  - the targets in force, which come from the dietitian apart from the PDF (DL-93);
  - the product saved for a "portion of" item, found by its words when logging (DL-95, DL-98).
  The foods behind her alternatives stay among "your foods", which the search lists first (DL-94), so an alternative can be added again from the item's list.
- **Why:** the PDF is the dietitian's plan; the draft is checked against it, and additions from elsewhere make that check harder.
- **Trade-off:** alternatives and the Friday mark are added again by hand after a new PDF, a few taps each.
- **In one sentence:** "A new PDF gives exactly its own menu; what was added before stays as saved foods, to add again if wanted."
- **Status:** decided by the owner and built (2026-12-16). **Links:** IMP-7, PLN-16, DL-91, DL-93, DL-94, DL-96, DL-97, DL-98.

<a id="dl-100"></a>
## DL-100 Food search results in alphabetical order
- **Problem:** the search listed the six best guesses (whole words, words early in the name, plain foods first). The owner prefers alphabetical order: it makes the list easier to scan. A guess also put a processed product before a plain food.
- **Options:** (a) better guesses; (b) alphabetical order, with a longer list.
- **Decision:** (b). The foods that match (every word typed starts a word of the name) are listed from א to ת: the user's own foods, then the national database. Weights before cooking stay last, with their mark (DL-87). Up to 30 of each; when there are more, a hint says to type more letters.
- **Why:** her choice; alphabetical order is predictable, so she knows where to look.
- **Trade-off:** a short query lists many foods, and the best match may be further down; more letters narrow it.
- **In one sentence:** "Search results are listed from א to ת, up to 30, and more letters narrow them."
- **Status:** decided by the owner and built (2026-12-16). **Links:** NUT-8, DL-86, DL-87, DL-94.

<a id="dl-101"></a>
## DL-101 Values for earlier entries that had none
- **Problem:** an item logged before a product was linked to it has no values (NUT-6), so the days before the link read "at least". The owner: filling them is right only where there was no calculation; where there was one, the new values may differ, and the old ones stand.
- **Options:** (a) fill every earlier entry of the item with the new food's values; (b) fill only entries with no values at all; (c) leave them.
- **Decision:** (b). When a plan version is saved and takes effect (a link added in the editor, DL-74), each entry logged under that plan with no value at all, no product of its own (DL-95) and an amount the food can convert, takes the values of the food now linked to its part. Entries with any value are never changed (NFR-6).
- **Why:** the earlier days become complete without rewriting what was worked out at the time.
- **Trade-off:** it happens when the plan is saved, not on its own later; entries under another plan, or of an item whose words changed, are not filled. A part with no amount ("a portion of") still needs its product (CHK-13).
- **In one sentence:** "Linking a product fills in the earlier entries of that item that had no values, and leaves alone those that had."
- **Status:** decided by the owner and built (2026-12-16). **Links:** NUT-6, NFR-6, NUT-10, CHK-13, DL-74, DL-82, DL-95.

<a id="dl-102"></a>
## DL-102 History, first slice: a week or a month, averages over logged days, days on target
- **Problem:** part 8 asks for history, daily, weekly and monthly summaries and a report for the dietitian (DIA-1…DIA-4, DAT-7). What a summary should say needs choices: how to average, what to do with days with nothing logged and with values that are unknown, how to show targets over a period, and where a past day is opened and changed.
- **Options:** for averages, (a) over every day of the period, or (b) over days with something logged (DIA-3). For targets, (a) the average against the target, or (b) on how many days the day itself was within it. For a past day, (a) a read-only page in History, or (b) Today's screen at that day, where it can be changed (DIA-2).
- **Decision:** (b) for all three. The History tab has "week" and "month" (the user's first day of the week, PRO), moved with "previous" / "next", never past today.
  - A summary: "days with entries: N of M" (a day with nothing logged is "no data", not a day of zeros, CHK-7); for calories, protein, carbs and fat, the average per day over those days ("at least" when some had items with no values, NUT-6), and, where a target was in force, "on target: X of Y days", with how many of them could not be told; the meals by state (DIA-4).
  - The days, newest first: calories and protein, "meals: done/all" and tags for skipped, not marked, eaten out, or "no data". A day opens on Today's screen at that day (`/day/<date>`), under the History tab.
  - A meal eaten by portion stays out of every total (DL-96); each day is compared with the targets in force that day (DL-93).
- **Why:** averaging empty days in would make a week with two forgotten days look like a diet; counting days on target says what a daily target means, where an average can hide one large day and one small one. Opening Today's screen keeps one place to change a day.
- **Trade-off:** a day logged in part (say, breakfast only) counts as logged and lowers the averages: the meals count beside it shows that. Day tabs (a single day's summary) are Today's screen itself. The report (DAT-7) and CSV (DAT-3) come in the next slice.
- **In one sentence:** "History sums up a week or a month over the days with entries, says on how many days each target was met, and opens any day on Today's screen to change it."
- **Status:** decided and built (2026-12-16). **Links:** DIA-1, DIA-2, DIA-3, DIA-4, CHK-7, NUT-6, DL-93, DL-96.

## DL-103 Menu changes that are not in force yet are said on Today and the plan screen, with the save at hand
- **Problem:** the owner entered values for an item in the menu editor and they reached neither Today nor its totals. Reproduced: editing the plan in force works on a copy (PLN-15, DL-74). "Save product" stores the values in the copy, and only "save changes", at the very end of a long page, puts the copy in force. Leaving the editor kept the copy without a word: the plan screen listed it as a draft to "continue", Today showed the old menu, and nothing said changes were waiting.
- **Options:** (a) every change to the plan in force takes effect at once, as a new version each time (alternatives from Today already work so, DL-91); (b) keep the copy, but say it is waiting wherever she looks and put the save within reach; (c) product values take effect at once and the rest waits for "save changes".
- **Decision:** (b).
  - When an edit copy of the plan in force says something else than it (same menu, instructions and targets, field order and import notes aside), Today and the plan screen show "there are menu changes not in force yet: until they are saved, Today does not show or count them", with "save changes" and "see the changes". If something blocks the save (a red mark), the editor opens at it.
  - In the editor, "save changes" sits in a bar above the tab bar, with "the changes are not in force yet" beside it. A draft from an import keeps its button there too.
  - The plan screen no longer lists the copy as a draft. A copy that says the same as the plan is not mentioned.
- **Why:** the copy protects the menu while it is half changed (a removed meal or an item marked red should not reach Today midway), so (a) would bring that problem back. (c) would give one editor two meanings of "save". What was missing was being told.
- **Trade-off:** one more step remains, now said where it matters. Saving puts the copy in force from today; days already logged get values filled in where they had none (DL-101).
- **In one sentence:** "Changes to the menu wait in a copy until 'save changes', and now Today and the menu say so, with the button right there."
- **Status:** decided and built (2026-12-16). **Links:** PLN-15, DL-74, DL-91, DL-101.

## DL-104 The dietitian report: a range of days, printed to PDF by the browser, and the same rows as CSV
- **Problem:** DAT-7 and US-14 ask for a report to send the dietitian: a chosen range, every day with planned vs actual, substitutions and skipped meals, daily totals and a summary, as a PDF and as CSV for Excel, with nothing outside the range. Open choices: how the range is chosen, what one day shows, how the PDF is made in Hebrew, how the CSV is laid out, and how the files leave the phone.
- **Options:** range: (a) dates typed, or (b) the period History shows; PDF: (a) a JavaScript PDF library, or (b) the page printed by the browser (DL-12); CSV: (a) one row per day, or (b) one row per food eaten plus a total row per day.
- **Decision:**
  - **Range:** both: "report for the dietitian" in History opens the report for the week or month shown (up to today), and the report has "from" / "to" dates, two weeks back by default (US-14), up to 400 days. A start after the end is refused.
  - **Content:** the targets in force (the last day in the range that had any), the period summary as in History (DL-102), then each day, oldest first. A day shows its totals, and a table of its meals in the plan's order with their state (done, partial, skipped, eaten out, not marked); under each meal, what was eaten with its amount, the plan's amount beside one outside it ("plan: 500 g"), and the kind of line: a substitution, an addition, eaten out (an estimate is marked "about"). Then the foods outside meals and the water. A meal by portion is listed and marked "not counted" (DL-96). Unknown values show "—", never 0 (NUT-6).
  - **Sections:** "the food in each meal" (off: each day's totals and meal states only) and "water". Measurements join when they exist (part 9).
  - **PDF:** "print or save as PDF" prints the page; print styles hide the app's controls and tab bar. On the iPhone the print window's share button sends a PDF.
  - **CSV:** one row per food eaten, a row for a meal with nothing listed, and a total row per day ("at least" when values are missing). UTF-8 with a BOM and CRLF (DAT-3), plain numbers, empty cells for unknown values, a leading apostrophe on text Excel would read as a formula. Shared like the backup (DL-61): the share sheet where it takes files, else a download. The file is built from what is on the screen, so the sheet opens inside the tap.
- **Why:** the browser lays out Hebrew right to left and with real fonts, which PDF libraries do poorly. One row per food lets the dietitian filter and sum in Excel. Opening from History saves picking dates for the common case.
- **Trade-off:** the PDF takes two taps on the iPhone (print, then share). Whether `window.print()` opens from the app added to the Home Screen is **not verified on her iPhone**. If it does not, the fallback is to share the report as an HTML file. The report has no charts yet.
- **In one sentence:** "The report is a page in the app for the days she picks; the browser prints it to a Hebrew PDF, and the same rows go out as a CSV that Excel opens in Hebrew."
- **Status:** decided and built (2026-12-16); **the PDF part is superseded by DL-110**: the owner found that the PDF export does not work on her iPhone. CSV check in Excel still pending. **Links:** DAT-3, DAT-7, US-14, DL-12, DL-61, DL-96, DL-102, DL-110, NUT-6.

## DL-105 The same food in several meals: one product, entered once, each item with its own amount
- **Problem:** the owner: the same product appears in several meals (one can of a product at dinner, two cans at lunch). The amounts differ, but the values per can are the same, and she had to enter them in each meal. Two causes: a product was linked to one item only (DL-78 carries an edit only to the same meal on another day type), and "קופסאות" was not read as the plural of "קופסה", so "2 cans" did not use the can's size.
- **Options:** (a) link a product to every item with the same food words when it is linked to one; (b) a shared list of "menu foods" edited in one place; (c) leave linking per item and copy values by hand.
- **Decision:** (a).
  - Linking a product (from the database, from a label, or "change food") links it to every item in the menu whose food has the same words (DL-97's match) and that had what this one had: no product, or the same product. An item linked to another product keeps it. Removing it removes it from those items too. Each item keeps its own amount.
  - Editing the product's values already changes them for every item linked to it, since they share one product.
  - For a menu linked before this change: an item with no product offers, in one tap, the product linked to the same words elsewhere in the menu. A linked item says how many more items share it.
  - "קופסאות" now matches "קופסה" as a unit word.
- **Why:** it is what she expects from "the same product", with no new screen. It keeps each item's amount, which is the dietitian's.
- **Trade-off:** words must match: a food written with an extra word ("X in water" beside "X") is another food to the menu, and is linked on its own. The change is in the edit copy until "save changes" (DL-103).
- **In one sentence:** "A product entered for one item reaches every item with the same food, each with its own amount."
- **Status:** decided and built (2026-12-16). **Links:** DL-78, DL-82, DL-88, DL-97, DL-103.

## DL-106 Body measurements, first slice: sessions, per-device series, reminders that start with the first measurement
- **Problem:** part 9 (BOD-1…BOD-8, US-11): record weight, waist and the seca's body composition, see how each changes, be reminded weekly (home scale) and every 14 days (seca and waist), and correct mistakes. Open choices: how a session is entered, what a trend is with few points, when a reminder starts, and what counts as a mistake.
- **Options:** for reminders, (a) from day one for both schedules, or (b) a schedule starts with its first measurement; for the trend, (a) a moving average, or (b) a straight line over the last few measurements (BOD-4); for typos, (a) accept any positive number, or (b) plausible ranges.
- **Decision:**
  - Two entries: "weigh in at home" (weight, and optionally the waist) and "measure on the seca" (weight, waist at the navel with a tape, and optionally body fat % and muscle mass from the seca report, BOD-8). A session is saved together (one session id), on a chosen day up to today.
  - A series is one kind from one device, never merged (BOD-7): home-scale weight, seca weight, waist, body fat, muscle mass. Each shows its latest value, the change since the one before and since the first, and from three measurements a straight-line trend per week over the last six; below three, "too few measurements".
  - Reminders (b): the home weigh-in when the last home-scale weight is 7 days old, the seca session when the last seca or waist measurement is 14 days old; shown on the body tab and on Today. Intervals are set from 1 to 90 days. The onboarding measurement starts its schedule.
  - Values outside plausible ranges (weight 20–400 kg, waist 30–250 cm, body fat 1–75 %, muscle 5–200 kg) are refused as typos. Values are stored in kg and cm and shown in the user's units (PRO-4).
  - Every measurement can be corrected or deleted (BOD-5).
- **Why:** someone who never weighs at home should not be reminded weekly to; a straight line over a few points says more than an average of two; a typo of 780 kg would bend every trend.
- **Trade-off:** no charts yet; the trend is a number. Charts (BOD-3), the measurements in the dietitian report (BOD-6) and the period choice (3 months, 6 months, a year) come in the next slice.
- **In one sentence:** "Measurements are entered by session, followed per device with the change and a simple trend, and remind only for the devices she uses."
- **Status:** decided and built (2026-12-16). **Links:** BOD-1, BOD-2, BOD-4, BOD-5, BOD-7, BOD-8, US-11, PRO-4, Q-19, Q-22.

## DL-107 Measurement charts drawn by the app, and the measurements in the dietitian report
- **Problem:** BOD-3 asks for trend charts over 3 months, 6 months, a year and all time; BOD-6 for the measurements in a form to share (DAT-7). Open choices: a chart library or our own drawing; how the home scale and the seca appear on one weight chart (BOD-7); which trend line; and how the measurements join the report.
- **Options:** for drawing, (a) a chart library (tens of kilobytes, a new dependency), or (b) a small SVG drawn by the app; for the weight, (a) one line, or (b) a line per device on the same axes; for the report, (a) a separate measurements report, or (b) a section of the dietitian report for the same dates.
- **Decision:**
  - (b) for drawing: a plain SVG, the time axis left → right in both languages (DL-39), the highest and lowest values and the first and last dates on the axes, a dashed straight line for the trend over the last six measurements (the same fit as BOD-4's number, DL-106), and a text description for a screen reader.
  - (b) for the weight: home scale and seca as two lines of different colour and mark, with a legend. They are never joined.
  - On the body tab a "charts" panel with the period (3 months by default, 6 months, a year, all), one chart per kind; with fewer than two points in the period, a line saying so.
  - (b) for the report: a "measurements" checkbox (on by default) adds, for the report's dates, a chart per kind, each device's values with their dates, and the change over the period. The CSV gets a "measurement" row per value, in the user's units.
- **Why:** the charts needed are simple and the app must stay small (NFR budget); a library would add a dependency for four lines. The dietitian sees food and body over the same days in one page.
- **Trade-off:** no zoom or tapping a point for its value; the values are listed under the chart instead (the body tab's list, the report's lines). Measurements before the report's start are left out, so the change is over the period only.
- **In one sentence:** "The app draws its own simple charts, a line per device, and the dietitian report shows the measurements of the same days."
- **Status:** decided and built (2026-12-16). **Links:** BOD-3, BOD-4, BOD-6, BOD-7, DAT-3, DAT-7, DL-39, DL-104, DL-106.

## DL-108 Workouts as one checkbox a day, counted in History and the report
- **Problem:** the owner wants to follow how many workouts she does: "a checkbox that only marks whether there was a workout that day". WRK-1…WRK-3 describe an A/B program, a log of A, B or rest, and A/B alternation.
- **Options:** (a) build WRK-1…WRK-3 as written; (b) one checkbox a day now, with the record shaped so A/B can be added later; (c) leave workouts for later.
- **Decision:** (b).
  - On Today, under water: "there was a workout this day", for the day shown (not a day that has not come). Unticking keeps the record, soft-deleted (CHK-10).
  - History's summary: "workouts: N of M days" for the week or month, counted on every day, food logged or not. The dietitian report: "worked out" under the day, and a "workout" row in the CSV.
  - One record per diary day (the `workoutDays` store, keyed by the day), `value: 'workout'`; it joins the strict backup check. No record is "no data", not a rest day.
- **Why:** it is what she asked for and takes one tap; an A/B program is more than she needs now. `value` leaves room for 'A', 'B' and 'rest' (WRK-1, WRK-2), and the day record for exercises later (WRK-4).
- **Trade-off:** no rest days, no kind of workout, no duration; WRK-1, WRK-2's A/B and WRK-3's alternation wait.
- **In one sentence:** "One tap marks a workout day, and History and the report count them."
- **Status:** decided and built (2026-12-16), owner request. **Links:** WRK-1…WRK-4, US-10, CHK-10, DAT-7.

## DL-109 History without a long list of days: the summary, a small calendar and a date field
- **Problem:** the owner: a long page with the whole history in detail makes no sense; better to export it, or to pick a date or a week and see that. "Even a week seems a lot to me. Maybe just a summary and quick access to specific dates." History showed the summary and then every day of the week or month as a row with its calories, protein and meal tags.
- **Options:** (a) keep the list, shorter rows; (b) the summary, then the period as a calendar of day numbers that open the day, and a date field for any date; (c) the summary only, with a date field.
- **Decision:** (b). Week or month as before, the summary on top (with the workouts, DL-108), then "days" as a calendar of seven columns: a day with something logged is tinted, a workout has a dot, today is outlined, days to come are greyed and cannot be opened. A tap opens the day on Today's screen (DIA-1, DIA-2). "Open a date" opens any day up to today. The detail goes out as a file: "export for the dietitian (PDF or Excel)" (DL-110).
- **Why:** the calendar shows at a glance which days were logged, in a few lines even for a month, and a day is one tap away; the details already have a home on Today's screen and in the report.
- **Trade-off:** the calories and meals of each day are no longer seen side by side; they are one tap away, or in the report.
- **In one sentence:** "History is a summary and a calendar; a tap on a day opens it, and the details go out as a report."
- **Status:** decided and built (2026-12-16), owner request. **Links:** DIA-1, DIA-2, DIA-3, DL-102, DL-108, DL-110.

## DL-110 The report's PDF is drawn on the device and shared as a file, not printed; the report is not shown in full on the screen
- **Problem:** the owner: "the PDF export does not work." DL-104 relied on the browser's print window (`window.print()`), and its trade-off said this was not verified in the app added to the Home Screen; most likely it does nothing there. She also does not want the long detailed page on the screen (DL-109).
- **Options:** (a) a PDF library with an embedded Hebrew font (a new dependency, and right-to-left text and mixed numbers done by hand); (b) share the report as an HTML file; (c) draw each A4 page on a canvas, where the browser lays out the Hebrew as it does on the screen, and put the page pictures into a PDF written by the app (a few dozen lines, no library).
- **Decision:** (c).
  - The report screen shows only the dates, the sections and the period's summary. "Make a PDF" lays the report out (title, targets, summary, measurements with their charts, then the days: a table per day with its meals) on A4 pages with page numbers, and "share the PDF" opens the share sheet (two taps, like the backup, so the sheet opens inside a tap, DL-61). A change of dates or sections asks for a new PDF. "CSV for Excel" stays as it was.
  - Runs of days with nothing to show become one line ("no data: 1.12–15.12").
  - Each page is a JPEG of about 144 dpi (around 100 KB a page). The canvas follows the same bidirectional rules as the screen; checked side by side in Edge.
- **Why:** it works wherever a canvas works, needs no font file and no dependency, and the pages look like the app. A library would mean shipping a Hebrew font and doing the text direction ourselves.
- **Trade-off:** the PDF's text is a picture: it cannot be selected or searched, and it is larger than a text PDF. The share sheet's handling of a PDF file on her iPhone is **not verified yet**; if sharing is refused, the app downloads the file instead.
- **In one sentence:** "The app draws the report's pages itself and shares them as a PDF file, because printing does not work in the app on the iPhone."
- **Status:** decided and built (2026-12-16); **iPhone check pending** (make → share → open the PDF in WhatsApp or Files). **Links:** DAT-7, US-14, DL-12, DL-61, DL-104, DL-109.

## DL-111 Coffee: types she sets up, one tap a cup, and what goes in it counted as one linked entry
- **Problem:** COF-1 and COF-2 (step 10, chosen by the owner next): one tap logs a cup; types and sizes are configurable; milk and sugar are optional and become **one** linked diary entry for nutrition, so nothing is counted twice (US-9). Open choices: what a type holds, how milk and sugar get their values, where the nutrients are counted, and where types are edited.
- **Options:** additions as (a) fixed fields (milk ml, sugar g) with built-in values, or (b) any food from her foods or the national database with an amount; counting as (a) a separate coffee total, or (b) a diary entry outside meals, counted in the day like a snack; and black coffee as (a) an entry with zero, or (b) no entry.
- **Decision:**
  - A type is a name, a cup size in ml, and up to five additions, each a food and an amount typed as on Today ("100 מ״ל", "1 כפית"), with the calories it comes to. Two types to start with: black coffee (200 ml) and espresso (30 ml); up to twelve. Types are edited in Settings → Coffee; a change reaches new cups only (NFR-6).
  - On Today, under water, a button per type logs a cup in one tap; the day's cups are listed with the calories of their additions and can be deleted.
  - (b) for counting: a cup with additions writes one diary entry outside meals (no plan link), named as the type, with the additions' nutrients summed and `linkedCoffeeId`; deleting the cup deletes it in the same transaction. It counts in the day's calories, History and the report, but is shown with the coffee, not among the snacks. A cup with nothing added writes no entry.
  - An addition whose values cannot be worked out (no values, or a unit the food does not know) leaves the cup's calories unknown rather than counting it as 0 (NUT-6).
  - COF-4: "coffee counts toward the day's drinking" in Settings, off by default (Q-14); when on, the cups' sizes are added to water, which says how much of it was coffee.
- **Why:** her milk and sugar are already in the food database or on a label; reusing the food search avoids a second set of values. One entry per cup keeps the day's totals honest and the report readable.
- **Trade-off:** if her menu already counts milk for coffee in a meal, adding milk to the coffee type counts it twice; then the type should have no milk, or the meal's milk should not be ticked. Caffeine (COF-3) is not shown. The report lists a cup with additions under "outside meals"; cups without additions are not in the report.
- **In one sentence:** "A cup of coffee is one tap; what goes in it is counted once, as one entry outside meals, and a cup's type is set up in Settings."
- **Status:** decided and built (2026-12-16). **Links:** COF-1, COF-2, COF-4, US-9, Q-14, NUT-6, NFR-6, DL-89, DL-90.

## DL-112 Lists that open show about three rows and scroll in a small window
- **Problem:** the owner: in every long list that opens, she would rather see three options and scroll down inside a small window than have the list open to its full length down the page.
- **Options:** (a) show three and a "more" button; (b) a window about three rows high that scrolls inside; (c) leave lists as they are.
- **Decision:** (b), for every list that opens: an item's options on Today, food search results (in the item editor, on Today and for coffee additions), the water and coffee lists of the day, all measurements, the lines an import left out and the plan's instructions. The window is about three and a half rows high, so the fourth row peeks out to say there is more, with a thin border; scrolling stops at its ends and does not move the page.
- **Why:** the page keeps its shape and the next item stays in sight; scrolling inside is what she asked for and needs no extra tap.
- **Trade-off:** a scroll inside a scroll is less obvious than a long list; the peeking row and border are the hint. Lists that are part of the page itself (a meal's items, the settings) are not boxed.
- **In one sentence:** "A list that opens shows about three rows and scrolls inside its own small window."
- **Status:** decided and built (2026-12-16), owner request. **Links:** DL-94, DL-100.

## DL-113 An item eaten with another meal: moved for the day by dragging its handle or from a list, never in the plan
- **Problem:** the owner sometimes combines meals ("I ate lunch's rice with dinner"). She asked to pull an item from one meal to another with her finger. Open choices: whether the move changes the plan or only the day; how a drag works on an iPhone screen that also scrolls; how a moved item is logged and counted; and how to do it without a drag (VoiceOver, NFR-9).
- **Options:** (a) change the plan (a new version with the item in the other meal); (b) a move for that day only; for the drag, (c) a long press anywhere on the row, or (d) a small handle on each item that drags at once and does not scroll the page; for the entries, (e) re-key them to the other meal, or (f) keep them pointing at the item's place in the plan and record the move beside them.
- **Decision:** (b), (d) and (f).
  - Each item on Today has a handle (six dots) at its end. Dragging it lifts the item; the meal under the finger is outlined; letting go there moves the item. Near the top or bottom of the screen the page scrolls by itself, so a far meal can be reached. A tap on the handle opens the day's other meals as buttons ("eat with:"), the way for VoiceOver and the keyboard; a moved item says "moved from …" and its list has "back to …".
  - The day's moves are kept in the day's record (`DayRecord.moves`, the store that was declared and unused). An entry keeps the item's own meal and keys, so logging, alternatives, the product chosen last (CHK-13) and the plan's history work as before; the day only shows and counts the item in the meal it was moved to.
  - Meal states count items where the day has them: a meal is complete when its remaining items are logged; skip and "eaten out" look at what is in the meal on the day. A meal whose items all went elsewhere is "eaten with another meal", not "not started" or "skipped", and counts as done in "x of y meals". History and the report list a moved item under the meal it was eaten with.
  - A move that no longer fits (the plan of that day changed and the meal or item is gone) is ignored.
- **Why:** combining meals is a choice of the day, not a new menu; changing the plan would make a new version for every such day. A handle drags without fighting the page's scrolling and without the iPhone's long-press menu; the list does the same without dragging. Keeping entries on their own keys means nothing else in the app had to change.
- **Trade-off:** a handle on every item adds a column to each row. A meal "by portion, no calorie counting" (DL-96) still decides by the item's own meal whether it is counted: an item moved out of it is still not counted, and an item moved into it still is. Moves are not carried to the next day.
- **In one sentence:** "An item can be dragged, or sent from a list, to another meal of the same day; only that day changes, and the item counts where it was eaten."
- **Status:** decided and built (2026-12-16), owner request; drag checked with touch in the browser, iPhone check pending. **Links:** CHK-17, CHK-7, CHK-13, NFR-9, DL-31, DL-96.

## DL-114 Workout A and workout B instead of one "there was a workout" checkbox
- **Problem:** the owner: instead of "there was a workout", two buttons, workout A and workout B; one of them or neither is marked as the day's workout. Days were already ticked with the single checkbox (DL-108).
- **Options:** (a) keep the checkbox and add A/B beside it; (b) two buttons, a tap on the marked one clears it; and for the days ticked before: (c) turn them into A, (d) keep them as "a workout" (neither A nor B), still counted.
- **Decision:** (b) and (d). Today shows "workout A" and "workout B"; the marked one is filled with ✓; tapping the other switches, tapping the marked one clears it. History counts workouts and A and B apart ("workouts: 3 of 7 days (workout A: 2 · workout B: 1)"), the calendar shows the letter on the day, and the report and CSV say "workout A" or "workout B". A day ticked before stays "a workout" until A or B is chosen. The workouts are named "A" and "B" with no description; naming them (WRK-1) and rest days wait.
- **Why:** it is what she asked for, with one tap a day; nothing ticked before is lost or guessed.
- **Trade-off:** A/B alternation (WRK-3) is shown only as the two counts, not as a check that A and B take turns.
- **In one sentence:** "The day's workout is A or B, one tap, and History and the report count each."
- **Status:** decided and built (2026-12-16), owner request. **Links:** WRK-1, WRK-2, WRK-3, DL-108.

## DL-115 Each nutrient its own colour in the calories and macros card
- **Problem:** the owner asked for some colour in the macros card, which was one green for every nutrient.
- **Options:** (a) one colour per nutrient for the dot, the number and the bar; (b) colour by status only (on target, over); (c) both.
- **Decision:** (c), kept simple: calories orange, protein pink, carbohydrate blue, fat mustard, fibre green, each for a dot before the name, the number eaten and the bar (the target range a pale tint of the same colour). Over a target the bar is red with diagonal stripes and the line under it red, so "over" is not taken for a nutrient's colour.
- **Why:** colours tell the rows apart at a glance; the stripes keep "over" readable for colour-blind eyes too.
- **Trade-off:** all five colours pass 4.5:1 on white for the numbers, so they are darker than the bright colours of some apps.
- **In one sentence:** "Each nutrient has its own colour, and going over a target is red with stripes."
- **Status:** decided and built (2026-12-16), owner request. **Links:** DSH-2, NFR-9, DL-93.
