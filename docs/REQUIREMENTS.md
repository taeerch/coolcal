# Software Requirements Specification (SRS)

| Field | Value |
|---|---|
| Project | COOLCAL — personal nutrition & fitness tracker (working name) |
| Document status | **v0.4 — approved by the owner for Phase 2 (2026-12-14).** Manual targets, plan-update frequency and optional body composition added. |
| Phase | 1 — Requirements Engineering |
| Last updated | 2026-12-14 |

Related documents: [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md) · [FEASIBILITY.md](FEASIBILITY.md) · [THREAT_MODEL.md](THREAT_MODEL.md) · [ROADMAP.md](ROADMAP.md)

> **Labels used throughout**
> - **[A-n]** — Assumption. Believed true but not confirmed by the owner. Listed in §9.
> - **[Q-n]** — Depends on an open question in [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md).
> - **Priority** — `M` Must (MVP), `S` Should (MVP if time allows), `C` Could (post-MVP), `W` Won't (this release).

---

## 1. Introduction

### 1.1 Purpose
This application turns a dietitian-issued nutrition plan into a fast daily checklist. It records what was actually eaten, along with the nutrition values valid at that moment, and keeps an accurate history of intake, body measurements, hydration, coffee and workout adherence.

### 1.2 Scope
- **Initial user:** one person, the owner, on an iPhone.
- **Secondary objective:** a public portfolio project that shows a disciplined engineering lifecycle.
- **Design constraint:** the system must be able to grow to several users without a full redesign. Multi-user support itself is **out of scope** for the MVP.

### 1.3 Definitions

| Term | Meaning |
|---|---|
| **Plan** | A nutrition plan as a logical entity, e.g. "Cut — Jan 2027". It has one or more versions. |
| **Plan version** | An immutable snapshot of a plan's content. Edits to an active plan create a new version. |
| **Meal** | A named eating occasion in a plan version, e.g. Breakfast or Lunch. |
| **Component** | A nutritional slot within a meal, e.g. "Protein — choose one". |
| **Option** | One interchangeable food choice for a component, with its prescribed quantity. |
| **Selection rule** | How options are combined: choose one, choose N, any combination up to N exchanges, or free/unlimited. |
| **Food item** | A food in the local catalogue, linked to a nutritional profile. |
| **Nutritional profile** | Nutrient values per stated basis (e.g. per 100 g cooked), with source and metadata. |
| **Diary entry** | A record of actual consumption, holding a **snapshot** of the nutrient values used. |
| **Diary day** | The local calendar date an entry belongs to, independent of UTC. |
| **Exchange / מנה** | A dietitian unit that stands for a fixed macro amount, e.g. one carb exchange ≈ 15 g carbohydrate. See [Q-3]. |

---

## 2. Stakeholders and users

| Stakeholder | Interest |
|---|---|
| Owner (primary user) | Fast daily logging, trustworthy numbers, privacy, near-zero cost. |
| Owner's dietitian (indirect) | The plan is followed as written and no quantities are invented. They don't use the app in the MVP. |
| Portfolio reviewers | Clear architecture, decision records, tests, security reasoning. |

---

## 3. Constraints

| ID | Constraint |
|---|---|
| CON-1 | The primary device is an iPhone. The development machine runs Windows 11. **No Mac is available** (confirmed). |
| CON-2 | Recurring cost should be **$0**, with a ceiling of about $15/year (optional domain) unless the owner approves more. |
| CON-3 | Personal health data must not leave the device without an explicit, documented privacy decision. |
| CON-4 | Nutrition values must come from authoritative databases or verified labels, never from AI estimates. |
| CON-5 | Plans are **mostly in Hebrew** (confirmed). Hebrew/RTL support is a first-class requirement for both the UI and imported content. |
| CON-6 | One developer, part-time. Scope must fit incremental delivery. |
| CON-7 | The public repository must never contain personal data, real plans, secrets or credentials. |
| CON-8 | v1 is personal and local-only. The owner intends to **move to a server and possibly commercial multi-user use later**. Domain and application layers must not depend on local storage, so that move needs new adapters, not a rewrite. |

---

## 4. Functional requirements

Requirement IDs are stable and are referenced by tests and ADRs.

### 4.1 Profile and onboarding (PRO)

| ID | Requirement | Pri |
|---|---|---|
| PRO-1 | Onboarding collects age (or birth date [Q-12]), height, body weight, body circumferences (see BOD-1), current goal (cut / maintain / bulk) and preferred units (metric / imperial). | M |
| PRO-2 | The current profile is stored separately from historical measurements. The onboarding weight and circumference values become the first measurement session. | M |
| PRO-3 | The user can change goal and units at any time. Goal changes are recorded with an effective date. | M |
| PRO-4 | All values are stored in canonical SI units (kg, cm, g, ml). Unit preference affects display and input only. | M |
| PRO-5 | Onboarding can be completed in under 2 minutes and any field except goal can be skipped. | S |

### 4.2 Plan import from PDF (IMP)

| ID | Requirement | Pri |
|---|---|---|
| IMP-1 | The user can upload a PDF nutrition plan, limited to 20 MB and 30 pages (tunable). | M |
| IMP-2 | Text-based PDFs are extracted **on the device**, with correct handling of Hebrew/RTL text order. | M |
| IMP-3 | Extracted content is parsed into a **draft** plan: meals → components → options (food text, quantity, unit), selection rules and free-text instructions. | M |
| IMP-4 | Every parsed field records a confidence state: `parsed`, `uncertain`, or `missing`. Missing quantities stay empty and are never filled with defaults. | M |
| IMP-5 | A review screen shows the draft next to the source text (or page image) and lets the user correct, add, delete and reorder anything before approval. | M |
| IMP-6 | A draft cannot be activated while any required field is `missing`. The user must fill it in or explicitly mark it "as directed by dietitian / unquantified". | M |
| IMP-7 | During review, each option's food text is matched to a catalogue food item. Suggestions are allowed; the user confirms every match. Confirmed matches are remembered for future imports. Built as DL-97: a food linked to the same words in any earlier plan is linked again in the next import, and the draft says how many foods are linked. Nothing else comes from the plan before: a new PDF gives exactly its menu (owner, DL-99). | M |
| IMP-8 | Image-only PDFs are processed with **on-device OCR** (Hebrew + English). **Promoted to Must:** the real plan PDF has no text layer (see [research/plan-pdf-analysis.md](research/plan-pdf-analysis.md)). | M |
| IMP-9 | Optional AI-assisted structuring sends document text to an external LLM, but **only** with per-upload, explicit consent. See [Q-6] and the threat model. | C |
| IMP-10 | The original PDF is kept locally and attached to the plan version, with an option to discard it. | S |
| IMP-11 | Logos, contact headers and footers are ignored. Footnotes (e.g. `**` notes listing permitted items) are attached to the options that reference them. | M |
| IMP-12 | Parsed numbers and units are validated (e.g. grams within a plausible range, known unit words). Anything suspicious is marked `uncertain` and shown next to the page image during review. | M |

### 4.3 Plan management (PLN)

| ID | Requirement | Pri |
|---|---|---|
| PLN-1 | Create a plan manually with the same editor used for import review. | M |
| PLN-2 | Add, remove and reorder meals, components and options, and edit quantities, units and selection rules. | M |
| PLN-3 | Plan versions are immutable once used. Editing an active plan creates a new version, which takes effect from a date the user chooses (default: today). | M |
| PLN-4 | Exactly one plan version is active for any given diary day. | M |
| PLN-5 | Duplicate a plan, archive a plan, and re-activate an archived plan. | M |
| PLN-6 | Replace the active plan by importing a new PDF. The old plan is archived, not deleted. | M |
| PLN-7 | Free-text dietary instructions (e.g. "drink 2 L water", "no fruit after 20:00") are kept and shown, but not enforced. | S |
| PLN-8 | **Daily targets** for kcal, protein, carbohydrate, fat (and optionally fibre). Each target can hold an **ideal value** and/or an **acceptable range** (min–max), set independently (e.g. ideal 120 g, acceptable 90–110 g is valid input). Targets come from the plan when it states them, or are **entered manually** by the user (e.g. targets the dietitian gave verbally). Targets are versioned with the plan version and take effect from a chosen date. When no target exists for a nutrient, the plan-derived value is used (see DSH-3). | M |
| PLN-15 | **Frequent plan updates** (owner: the plan is dynamic and may change about every two weeks): creating the next version by duplicating the active one and editing it must be fast, and the editor shows what changed compared with the previous version. | M |
| PLN-9 | A plan version that has diary entries cannot be hard-deleted. It can only be archived. | M |
| PLN-16 | **Alternatives added from Today** (owner, DL-91): a food can be added to an item of the plan as a new option, kept in the menu as a new version in force from that day, also on the same item of the other day types. Its amount starts at the amount that matches the item's option in what the item's kind is about (a carb by carbohydrate, a protein by protein, a fat by fat, else calories, DL-92), with the calories shown; the kind is inferred, can be changed, and is kept on the item. A different amount or a food of another kind is allowed and said. It gets a short name, and on Today it lists like the plan's options; the plan screen marks it. | M |
| PLN-10 | **Day variants:** a plan version can hold more than one day template (e.g. a regular day and a Friday template with different meals). Each template is assigned to weekdays. The checklist uses the template for that diary day's weekday. | M |
| PLN-11 | **Optional meals:** a meal can be marked optional ("if needed"). Skipping an optional meal is not counted as non-adherence. A meal can also be marked "by portion, no calorie counting" (owner, DL-96): it is left out of the day's calories and macros. | M |
| PLN-12 | **Quantity kinds:** an option's quantity can be exact (150 g), a count (2 slices, 2 eggs), household units (2 tablespoons), a range (2–3), a minimum (at least 2), "as much as you like" or **unquantified** ("a portion of fish"). Each kind is stored as written; none is converted to a number the dietitian didn't write. | M |
| PLN-13 | **Item constraints and frequency limits** stored as written, e.g. "up to 100 kcal per item", "(preferably) at least 20 g protein", fat-percentage descriptors ("5%"), "once a week". These are shown as guidance. Per-portion limits are checked against the linked product's values and can be edited (owner, DL-83). Frequency limits can show a count for the current week. | S |
| PLN-14 | **Composite options:** a single option can combine foods (e.g. "½ cup cottage cheese + vegetables"). Logging it creates entries for every part. | M |

### 4.4 Daily checklist (CHK)

| ID | Requirement | Pri |
|---|---|---|
| CHK-1 | The Today screen lists the active version's meals and components in plan order. | M |
| CHK-2 | Each component can be logged with **one tap** on its prescribed option at the prescribed quantity, shown as a checkbox-style row (✓). In a "choose one" component, once one option is checked the others are shown greyed; checking one of them anyway logs it as an extra beyond the plan, marked in red (owner, DL-81). **Options written as a range or a bound** ("3–4 slices", "at least 2", "up to 2") show **− / + buttons instead of the checkbox**: the first + logs the default number (range and "at least": the lower number; "up to": the upper number) (owner, 2026-12-15, DL-52, DL-54). | M |
| CHK-3 | The actual quantity can be changed, as an absolute value or as a fraction of the prescribed amount (½, ¾, 1, 1½, custom). Example: the plan says 100 g, the user logs 150 g. The change applies to that diary entry only; the plan stays as it is (owner, 2026-12-15). | M |
| CHK-4 | A food can be substituted with something outside the plan options. The entry is flagged as a substitution. | M |
| CHK-5 | Unplanned foods can be added to a meal or as a standalone snack. | M |
| CHK-16 | **One row per item, the same for every item** (owner, DL-91, DL-92, DL-94): the checkbox and the option's text, starting at the option logged last. An item with more than one option opens its list, the same in every state: the options alike (the plan's and the user's own), a tap to choose or swap, "+ also" for one more, and a search that shows the item's matching options first, then foods to add as a new alternative. An item with one option has no list. | M |
| CHK-17 | **An item eaten with another meal** (owner, DL-113): on Today an item can be moved to another meal of that day, by dragging its handle or from a list of the day's meals, and moved back. Only the day changes, never the plan; the item counts in the meal it was moved to (states, History, the report). | S |
| CHK-6 | A meal can be marked skipped. **There is no "complete meal" action** (owner decision 2026-12-14): the Today screen is a **checklist with checkmarks**, one per option; tapping a checked item again unchecks it. | M |
| CHK-7 | Each meal shows one of these states: `not started`, `partial`, `complete`, `skipped`, `eaten out` (CHK-14). **Owner decision (2026-12-14):** once a diary day has ended, a non-optional meal left unmarked in a day that has **at least one logged item** counts as **skipped (automatic)**, i.e. zero intake for that meal, and is shown as such (distinguishable from an explicit skip). A day with **nothing logged at all** is **no data**: it is not counted as zero and is excluded from averages (a forgotten day is not a fasting day). Unmarked optional meals are "not needed" (PLN-11). | M |
| CHK-14 | **Eaten out / restaurant meal** (owner request): a **checkbox "eaten out" next to the meal's title**, shown only on meals where it is enabled (**default: lunch only**; configurable per meal in the plan editor). Checking it replaces the meal's items, which are not counted as missing. A short description and the user's own kcal/macro estimate are optional, and an estimate is labelled "user estimate". Without an estimate, the meal's nutrients are unknown and the day's totals are marked incomplete (NUT-6). Expected to be rare. | M |
| CHK-15 | **− / + next to every quantified item** (owner, 2026-12-15, DL-54) for small deviations from the plan: one step is **10 g / 10 ml**, or **1** piece or household unit. + or − on an unlogged item logs the default amount ± one step. Reaching 0 removes the entry (that is the undo, CHK-10). The logged amount stays in the plan's unit, and a deviation from the plan is shown next to it (CHK-8). Bigger changes use CHK-3. | M |
| CHK-8 | The UI shows planned and actual quantities side by side. **Quantities keep the unit written in the plan** ("2 slices", "2 tablespoons") and are never replaced by grams. When the gram weight is known, it is shown in parentheses: "2 slices (60 g)". Entering a gram weight is optional (owner, 2026-12-15, DL-51). **An amount outside what the plan allows is shown in red, with the plan's amount next to it** (owner, 2026-12-15, DL-76). | M |
| CHK-9 | Optional notes can be added per meal and per day. | S |
| CHK-10 | Every log action can be reversed right away and edited later. **There is no global "undo last action" button** (owner, 2026-12-14): a checklist item is reversed by tapping it again, a skip or "eaten out" by unticking it, and an entry is edited or deleted from its row. | M |
| CHK-11 | Logging works fully offline. | M |
| CHK-12 | A day can be marked "fully logged" so that analytics can tell complete days from incomplete ones. | S |
| CHK-13 | For unquantified or capped options ("a portion of fish", "up to 100 kcal"), the user enters the actual product and amount when logging. One tap keeps the last amount used. Built as DL-95: the tap logs, then the question opens under the row, the amount starts within the cap; not asked in a meal eaten by portion (DL-96). | M |

### 4.5 Nutrition data and calculation (NUT)

| ID | Requirement | Pri |
|---|---|---|
| NUT-1 | Each food tracks energy (kcal), protein, carbohydrate, fat and dietary fibre. | M |
| NUT-2 | The schema can hold more nutrients (sugars, saturated fat, sodium, micronutrients) without migrating existing records. | M |
| NUT-3 | Each nutritional profile records: source (database, version and ID, or "label"), basis quantity and unit, food state (raw / cooked / dry / prepared / as-sold), whether values cover the edible portion, and the date captured. | M |
| NUT-4 | Nutrient values are computed as `value_per_basis × quantity / basis_quantity`. Cross-unit conversion (ml ↔ g) needs an explicit density. Piece/serving units need an explicit gram weight. **No silent conversion.** When the weight is unknown, logging is **not blocked**: the entry keeps the unit as written, its nutrients are unknown (`null`), and totals show "≥ X (incomplete)" (NUT-6, DL-51). | M |
| NUT-5 | **MVP: all quantities are weights as eaten, i.e. after cooking** (owner decision). Foods that are normally cooked must be linked only to cooked/prepared nutrition profiles. Foods eaten as they are (fruit, bread, cheese) use their ready-to-eat profile. Every profile still records its `state` field, so **raw/dry weights with conversion can be added later** without a migration. Search ranks raw/dry profiles last, with a "before cooking" badge, and a linked one shows a warning (DL-87; previously "hides"). | M |
| NUT-6 | A missing nutrient value is stored as `null`, not 0. Totals that include unknowns are marked "≥ value / incomplete". | M |
| NUT-7 | Foods can be entered manually from a product label, with the label's basis (per 100 g / per serving), and the size of the product's own unit ("bottle = 250 ml") (owner, DL-82). | M |
| NUT-8 | A bundled, offline reference dataset is available for search (see FEASIBILITY §4). Online lookups, if any, are optional. Results are listed in alphabetical order (owner, DL-100). | M |
| NUT-9 | Branded foods and generic foods are told apart in the UI. | S |
| NUT-10 | Updating a food's profile creates a new profile version. Past diary entries keep their snapshot values. | M |
| NUT-11 | Values are displayed rounded (kcal to 1, macros to 0.1 g) but stored with full precision. | M |

### 4.6 Daily dashboard (DSH)

| ID | Requirement | Pri |
|---|---|---|
| DSH-1 | Shows totals for kcal, protein, carbohydrate, fat and fibre for the selected day. | M |
| DSH-2 | Shows progress against targets and the remaining amount. Each nutrient has its own colour (owner, DL-115). | M |
| DSH-3 | Target source is always labelled: **"Dietitian target"** (explicit in the plan), **"Manual target"** (entered by the user, PLN-8) or **"Plan-derived"** (computed). Where a target has both an ideal value and an acceptable range, the dashboard shows both (e.g. a band for the range and a marker for the ideal), and status is "in range", "below" or "above". A plan-derived target is shown as a **range** (min–max across alternatives) plus the value for the default options, never a single false-precision number. | M |
| DSH-4 | Totals update immediately whenever an entry is created, edited or deleted. | M |
| DSH-5 | Incomplete data (unknown nutrients, unlogged meals) is visibly flagged. | M |
| DSH-6 | The real plan has **no written daily targets** (the owner enters them manually, PLN-8) and some unquantified options. Plan-derived targets are therefore labelled **partial** whenever an option has no quantity, and no quantity is ever guessed. | M |

### 4.7 Food diary and history (DIA)

| ID | Requirement | Pri |
|---|---|---|
| DIA-1 | Browse any past day and see its entries and totals. History opens a day from a calendar of the week or month, or any date from a date field (DL-109). | M |
| DIA-2 | Edit and delete historical entries, keeping a modification timestamp. | M |
| DIA-3 | Daily, weekly and monthly summaries (averages count logged days only, with the number of days shown). Built as DL-102, with the days each target was met. | M |
| DIA-4 | Adherence metrics: % of planned components logged as planned, substituted, partial or skipped. | S |
| DIA-5 | Compare two periods (e.g. this week vs last week). | S |
| DIA-6 | Changes to plans or food data never alter existing entries (guaranteed by snapshots, NUT-10). | M |

### 4.8 Body measurements (BOD)

| ID | Requirement | Pri |
|---|---|---|
| BOD-1 | Record a measurement: date and time, kind (body weight, waist circumference, body-composition value), value and **device/method** (home scale, seca body-composition analyser, tape). The default circumference is **waist at navel level** (owner decision). The measurement site is stored so readings stay comparable. More circumferences can be enabled later. Built as DL-106. | M |
| BOD-2 | **Two reminder schedules** (owner requirement): home-scale weight **weekly**; seca weighing + waist **every 14 days**. Both intervals are configurable and shown as in-app "due" banners (no push needed). Off-cycle measurements are allowed. Built as DL-106: a schedule starts with its first measurement. | M |
| BOD-3 | Trend charts for weight and each circumference over 3 months, 6 months, 1 year and all time, with the change since the previous session and since the start. Built as DL-106 (the changes) and DL-107 (the charts). | M |
| BOD-4 | Trend lines suit the data density. With weekly or bi-weekly points, show point-to-point change and a linear trend over the last N measurements. A 7-day moving average is not used, because there are too few points. There are no conclusions from a single point, and "too few measurements" appears when there are fewer than 3 sessions. | M |
| BOD-5 | Edit and delete measurements. Built as DL-106. | M |
| BOD-6 | **Export measurement history** (table + trend) to share or to keep (see DAT-7). Built as DL-107: a section of the dietitian report and rows in its CSV. | M |
| BOD-7 | **Trends are computed per device.** Home-scale and seca weights are never merged into one trend line, because devices differ in calibration and conditions. They can be shown on one chart as separate series. | M |
| BOD-8 | Optional body-composition values from the seca report: **body-fat %** and **muscle mass** (owner: the device provides them; support is optional). Stored as additional measurement kinds with device = seca; same per-device trend rules (BOD-7). | C |

### 4.9 Workout adherence (WRK)

| ID | Requirement | Pri |
|---|---|---|
| WRK-1 | Define an A/B program manually: two named workouts with optional free-text descriptions. For now the two are named "A" and "B" and have no descriptions (owner, DL-114). | M |
| WRK-2 | Each day can be logged as `Workout A`, `Workout B`, `Rest`, or left unrecorded (the default, shown as "no data"). Optional additional activity can be added as free text with optional duration. First built in the owner's simpler form (DL-108): one "there was a workout" checkbox a day; then, on her word, "workout A" and "workout B", one or neither (DL-114). Rest and extra activity wait. | M |
| WRK-3 | Weekly and monthly frequency, and A/B alternation, are shown. Frequency built as DL-108 (History and the dietitian report), with A and B counted apart (DL-114). | M |
| WRK-4 | The schema allows exercises, sets, reps and load to be added later without changing session records. | M (design) |
| WRK-5 | Upload a workout program PDF (reusing the import pipeline). | C |

### 4.10 Water and coffee (HYD / COF)

| ID | Requirement | Pri |
|---|---|---|
| HYD-1 | One tap adds the default serving: a **250 ml glass** (owner, 2026-12-15; was 150 ml, DL-48), shown as a **glass icon without text** (with an accessible label). The size is configurable and more presets are allowed. | M |
| HYD-2 | A **"−" button next to the glass** removes one glass **after a confirmation dialog** (owner, 2026-12-14). Custom amounts, and editing or deleting entries from the day's water list. | M |
| HYD-3 | Daily total shown in litres, with an optional target and progress. | M |
| COF-1 | One tap logs a cup. Coffee types and serving sizes are configurable. Built as DL-111. | M |
| COF-2 | Additions (milk type and amount, sugar) are optional. They become **one linked diary entry** for nutrition, so nothing is counted twice. Built as DL-111: additions are foods with amounts; the entry is outside meals. | M |
| COF-3 | Caffeine is shown only when the coffee type has a sourced caffeine value. Otherwise it reads "unknown". | S |
| COF-4 | Whether coffee counts toward hydration is a configurable setting, off by default [Q-14]. Built as DL-111. | S |

### 4.11 Data management (DAT)

| ID | Requirement | Pri |
|---|---|---|
| DAT-1 | Full export to a versioned JSON backup. The backup can optionally be passphrase-encrypted (strongly recommended). | M |
| DAT-2 | Restore from backup. The restore is validated, migrated if older, and done in one transaction. | M |
| DAT-3 | CSV export of the diary, measurements, hydration and workouts. Encoding is UTF-8 **with BOM**, so Hebrew opens correctly in Excel. | M |
| DAT-7 | **Share-with-dietitian report** (owner requirement): choose a date range and get a readable Hebrew report with daily food entries (planned vs actual, substitutions, skipped meals), daily totals, adherence summary, and optionally measurements and trend. It is shared through the iOS share sheet (WhatsApp, Mail, Files) as **PDF** and/or as **CSV/Excel**. The report contains only the selected range and sections. Built as DL-104; the PDF is drawn on the device and shared as a file (DL-110, the owner found that printing did not work on her iPhone; iPhone check pending). | M |
| DAT-4 | "Delete all data", with confirmation. | M |
| DAT-5 | Backup reminder when the last backup is more than N days old (default 7). | M |
| DAT-6 | Request persistent storage from the browser and show the result in Settings. | M |

### 4.12 Localisation (I18N)

| ID | Requirement | Pri |
|---|---|---|
| I18N-1 | **Hebrew is the default UI language (RTL).** English is a second language that can be switched in Settings (owner decision). All strings are externalised from day one. | M |
| I18N-2 | Layout uses logical CSS properties (start/end), so both directions work from one codebase. E2E tests run in both `he` and `en`. | M |
| I18N-3 | Mixed Hebrew/English/number content (e.g. "150 ג' chicken breast") displays correctly through bidi isolation. | M |
| I18N-4 | Numbers, dates and units are formatted per locale with `Intl`. The week start day is configurable (default Sunday for `he`). | M |
| I18N-5 | Fallback: if English slips, Hebrew ships first and English follows. The architecture stays bilingual either way. | — |

---

## 5. Non-functional requirements

| ID | Category | Requirement | Measure | Pri |
|---|---|---|---|---|
| NFR-1 | Performance | Today screen interactive quickly after launch. | ≤ 1.5 s on the target iPhone after first install (warm start) | M |
| NFR-2 | Performance | Logging feedback. | UI response ≤ 100 ms; totals updated ≤ 200 ms | M |
| NFR-3 | Efficiency | Logging a fully on-plan day. | ≤ 1 tap per component; ≤ 15 taps for a 5-meal day | M |
| NFR-4 | Offline | All tracking works without network. | Full E2E suite passes in offline mode | M |
| NFR-5 | Reliability | No data loss on crash or forced app close. | Every write is a committed transaction before its UI confirmation | M |
| NFR-6 | Integrity | Historical totals do not change. | Regression test: editing plans or foods never changes past day totals | M |
| NFR-7 | Privacy | No personal data sent off device by default. | Network inspection test: zero outbound requests carrying user data | M |
| NFR-8 | Security | Strict Content Security Policy, no third-party runtime scripts. | CSP header present; no external `script-src` | M |
| NFR-9 | Accessibility | WCAG 2.2 AA where it applies. | Touch targets ≥ 44×44 pt; Dynamic Type up to 200%; VoiceOver labels on all controls | M |
| NFR-10 | Usability | One-handed use. | Primary actions within the bottom 60% of the screen | S |
| NFR-11 | Maintainability | Layered architecture, typed code. | Domain logic has no UI or storage imports (lint-enforced); TS strict mode | M |
| NFR-12 | Testability | Domain coverage. | ≥ 90% line coverage on domain and calculation modules; no coverage target for UI | M |
| NFR-13 | Portability | The data model can support multiple users later. | Every user-owned record carries `userId` | M |
| NFR-14 | Cost | Recurring cost. | $0 (optional domain excepted) | M |
| NFR-15 | Recoverability | Restore after device loss. | Documented and tested restore from backup on a fresh install | M |
| NFR-16 | Bundle size | Initial download. | ≤ 500 KB JS gzipped, excluding lazy-loaded PDF/OCR modules and the food dataset | S |

---

## 6. User stories with acceptance criteria

Acceptance criteria use Given/When/Then and map to requirement IDs. They form the basis of [TESTING.md](TESTING.md), which will be created in Phase 3.

**US-1 Onboarding** *(PRO-1, PRO-2)*
As a new user, I want to enter my basic data once so that tracking starts with a baseline.
- Given a fresh install, when I complete onboarding with weight 80 kg and waist 90 cm, then the profile is saved and exactly two BodyMeasurement records exist, dated now.
- Given imperial units selected, when I enter 176 lb, then 79.83 kg (±0.01) is stored and 176 lb is displayed.

**US-2 Import a plan** *(IMP-1…IMP-7)*
As a user, I want to upload my dietitian's PDF and get an editable draft so that I don't type the whole plan.
- Given a synthetic image-only Hebrew PDF fixture (rendered like the real plan), when it is imported, then the draft contains every meal heading in the fixture, in the same order.
- Given a fixture where one option has no quantity, then that option is flagged `missing` and the "Activate" button is disabled until it is resolved.
- Given any import, then no field holds a value that does not appear in the source text unless the user entered it (verified against fixtures).

**US-3 Plan versioning** *(PLN-3, DIA-6, NFR-6)*
As a user, I want to edit my plan without corrupting my history.
- Given 14 logged days on plan version 1, when I change a portion and save, then version 2 becomes active from the chosen date and the totals of all 14 past days are unchanged.

**US-4 One-tap logging** *(CHK-2, CHK-7, NFR-3)*
As a user, I want to tick off what I ate in seconds.
- Given lunch with components Protein (choose one) and Carbs (choose one), when I tap "150 g chicken breast", then a diary entry is created with that quantity, the Protein component shows ✓, and lunch shows `partial`.
- Given "180 g chicken breast" is checked, when I tap +, then the entry becomes 190 g and the row shows it is 10 g above the plan (CHK-15).
- Given "3–4 slices" (a range), then the row shows − / + instead of a checkbox. When I tap + once, 3 slices are logged; + again → 4; + again → 5, shown as above the plan. When I tap − until 0, nothing is logged for it (CHK-2, CHK-15).
- When I tap a carb option as well, lunch shows `complete`.
- When I mark dinner "skipped", dinner contributes nothing to totals, and history shows it as `skipped`, not `complete` and not `no data`.
- Given a past day with breakfast and lunch logged and dinner left unmarked, then dinner shows `skipped (automatic)` and contributes 0. Given a past day with nothing logged, then the day shows `no data` and is excluded from weekly averages.

**US-4b Eaten out** *(CHK-14)*
- When I tick "eaten out" next to lunch, with no estimate, then lunch shows `eaten out`, its items are hidden and not counted as missing, and the day's totals show "incomplete". When I add an estimate of 700 kcal, then it counts toward totals labelled "user estimate". Unticking restores the items.
- Other meals show no "eaten out" checkbox unless it is enabled for them.

**US-5 Partial portion and substitution** *(CHK-3, CHK-4)*
- Given a 150 g prescription, when I choose ½, then 75 g is recorded and nutrients scale linearly.
- When I substitute a food outside the options, the entry is flagged `substitution` and counts toward the component's completion.

**US-6 Trustworthy numbers** *(NUT-3…NUT-6)*
- Given a food with fibre = null, then the day's fibre total is shown as "≥ X g (incomplete)".
- Given a prescription in ml and a food profile in g with no density, then the match is blocked with an explanation.
- Given "2 slices" of a food whose slice weight is unknown, when I check it, then it is logged as "2 slices", that food's nutrients are unknown and the day's kcal total shows "≥ X (incomplete)". When I optionally add the slice weight, the row shows "2 slices (60 g)" and the total becomes complete.
- Given "150 g rice" in a plan, then the matcher offers only cooked/ready-to-eat rice profiles. Raw/dry profiles are never offered in the MVP.

**US-7a Manual targets** *(PLN-8, DSH-3)* — synthetic values
- Given a manual protein target with ideal 120 g and acceptable range 90–110 g, when the day's protein is 95 g, then the dashboard shows "in range", 25 g below ideal, labelled "Manual target".
- Given a manual kcal target of 1,800 and no carbohydrate target, then carbohydrate shows the plan-derived range.

**US-7 Dashboard ranges** *(DSH-3)*
- Given a plan with no explicit targets and a protein component whose options give 30–40 g protein, then the plan-derived protein target shows as a range that includes 30–40 g for that component, labelled "Plan-derived".

**US-8 Water** *(HYD-1…HYD-3)*
- Given the 250 ml default, when I tap the glass icon 8 times, then the day total reads 2.00 L. When I tap "−" and confirm, it reads 1.75 L; when I tap "−" and cancel, it stays 1.20 L. "−" is disabled at 0.

**US-9 Coffee with milk** *(COF-2)*
- When I log a cappuccino with 100 ml milk, then exactly one coffee entry and one linked nutrition entry exist, and deleting the coffee entry deletes the linked entry too.

**US-10 Workout adherence** *(WRK-2, WRK-3)*
- Given a week with A, B, Rest and four unrecorded days, then weekly frequency = 2 workouts, 1 rest, 4 no data.

**US-11 Bi-weekly measurements and trend** *(BOD-1…BOD-4)*
- Given the last home-scale weight was 7 days ago, then a "weekly weigh-in due" banner appears. Given the last seca/waist session was 14 days ago, then a "seca + waist due" banner appears. Saving the matching measurement clears each banner.
- Given 4 seca weights and 8 home-scale weights, then the weight chart shows two separate series with separate trends, never one merged line.
- Given only 2 measurements for a metric, a "too few measurements" notice appears instead of a trend.

**US-14 Share with my dietitian** *(DAT-7, DAT-3)*
As a user, I want to send my dietitian my food diary for the last two weeks.
- Given 14 logged days, when I choose that range and "Share as PDF", then the iOS share sheet opens with a Hebrew RTL report containing every day, planned vs actual, skipped meals marked as skipped, and daily totals.
- When I choose "Excel/CSV", Hebrew text opens correctly in Excel (UTF-8 BOM).
- No data outside the selected range is included.

**US-12 Backup and restore** *(DAT-1, DAT-2, NFR-15)*
- Given a populated database, when I export an encrypted backup, wipe data and restore with the right passphrase, then every record is identical (deep-equal). With a wrong passphrase, nothing is written and a clear error is shown.

**US-13 Day boundaries** *(see DATA_MODEL, [Q-9])*
- Given an entry logged at 00:30 local time, then it belongs to the day defined by the configured day-start rule. Given a time-zone change while travelling, then existing entries keep their original diary day.

---

## 7. MVP scope

### 7.1 In scope (MVP)
1. Profile, preferences, units, onboarding.
2. Manual plan editor with versioning, archive and duplicate.
3. Daily checklist with planned vs actual, partial, substitution, unplanned foods, skip, notes, undo.
4. Offline food catalogue (bundled reference dataset + manual label entry) with nutrient snapshots.
5. Daily dashboard with labelled targets and ranges.
6. Diary history with daily, weekly and monthly summaries.
7. PDF import with **on-device Hebrew OCR** (the real plan is image-only), heuristic parsing and mandatory review.
8. Water and coffee tracking.
9. A/B workout adherence.
10. Body measurements: weekly home-scale weight, bi-weekly seca weight + waist, per-device trends.
11. Encrypted JSON backup/restore, CSV export, delete-all.
12. **Share-with-dietitian report** (PDF + CSV) for the diary and measurements.
13. **Hebrew-first RTL UI**, with English switchable.

### 7.2 Out of scope (MVP) — candidates for later
Body-composition fields beyond weight (BOD-8, optional — Q-22) · raw/dry food weights with conversion · server backend / multi-user / commercial features · AI-assisted extraction · barcode scanning · Apple Health · reminders/notifications · recipes · grocery lists · multi-device sync · multi-user · dietitian collaboration · detailed workout logging · micronutrients.

### 7.3 Explicitly not planned
Any server-side storage of personal data in v1 · social features · calorie estimation from photos · AI-generated nutrient values.

---

## 8. Prioritised requirement summary

Ordered by priority, dependencies and risk:

1. **Foundation:** NFR-5, NFR-6, NFR-11, NFR-13, CON-8, PRO-4, NUT-3, NUT-4, NUT-10, I18N-1…4 — data model, units, snapshots, server-ready ports, Hebrew/RTL shell. Every other feature depends on these.
2. **Core value loop:** PLN-1…4, CHK-1…8, CHK-10, CHK-11, CHK-14, NUT-1, NUT-6…8, DSH-1…5.
3. **Data safety:** DAT-1, DAT-2, DAT-5, DAT-6, NFR-15 — scheduled **early**, because iOS storage is only best-effort (see FEASIBILITY §6).
4. **History & sharing:** DIA-1…3, DIA-6, DAT-3, DAT-7 (dietitian report).
5. **Secondary trackers:** HYD-*, COF-1…2, WRK-1…4, BOD-*.
6. **Import:** IMP-1…7. High value, but also the highest uncertainty. A research spike comes first (ROADMAP Phase 2).
7. **Should items:** the remaining `S` requirements.

---

## 9. Assumptions

| ID | Assumption | Impact if wrong |
|---|---|---|
| A-1 | ~~The developer has no Mac.~~ **Confirmed.** | — |
| A-2 | ~~Plans are text-based.~~ **Disproved:** the real plan is an **image-only** PDF (generated, not a phone scan; clean ~190 dpi). | OCR is now in the MVP (IMP-8); risk R2 rises. |
| A-3 | One iPhone for v1 (**confirmed**). Server and multi-user come later (CON-8). | — |
| A-4 | The owner accepts responsibility for regular backups, helped by reminders. | Without that, a device loss means data loss. |
| A-5 | ~~Plan quantities refer to the stated state.~~ **Decided: all MVP weights are as eaten / after cooking** (NUT-5). | — |
| A-6 | The repository will be public on GitHub. | Affects licence, CI and hosting choices. |
| A-7 | No medical-device claims. The app is a personal log, not medical advice. | Regulatory exposure. |
| A-8 | The device has a passcode and Face ID enabled. | Changes the threat model (see THREAT_MODEL). |
| A-9 | Commercial use, if pursued, would come after a separate requirements phase covering privacy law (e.g. the Israeli Privacy Protection Law and its 2025 Amendment 13; GDPR if serving EU users), terms of service and medical disclaimers. **None of this is in the v1 scope.** | Building commercial features too early would inflate v1. |
