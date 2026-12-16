# Data Model

- **Status:** Draft v1 for **owner review** (Phase 3 exit criterion), 2026-12-14.
- **Scope:** the logical model (domain types) and its mapping to IndexedDB. All examples are synthetic.
- **Related:** [ARCHITECTURE.md](ARCHITECTURE.md), [REQUIREMENTS.md](REQUIREMENTS.md), [DECISION_LOG.md](DECISION_LOG.md) DL-27…DL-33.

---

## 1. Principles

1. **Store what was written, never a guess.** Quantities keep their kind ("at least 2", "a portion"). Missing nutrient values are `null`, not 0 (PLN-12, NUT-6).
2. **History is immutable.** Plan versions are frozen once they are used. Nutrition profiles are versioned. Every diary entry carries its own nutrient snapshot (NFR-6, DIA-6).
3. **One transaction per user action** (NFR-5).
4. **Server-ready records** (CON-8, NFR-13): every user-owned record has `id` (UUIDv7), `userId`, `createdAt`, `updatedAt` and `deletedAt` (soft delete).
5. **Canonical units**: g, ml, kg, cm, kcal. Display units are a preference (PRO-4).

---

## 2. Entity overview

```mermaid
erDiagram
  USER_PROFILE ||--o{ GOAL_CHANGE : has
  PLAN ||--|{ PLAN_VERSION : "has versions"
  PLAN_VERSION ||--|{ DAY_TEMPLATE : contains
  DAY_TEMPLATE ||--|{ MEAL : contains
  MEAL ||--|{ COMPONENT : contains
  COMPONENT ||--|{ OPTION : "alternatives"
  OPTION ||--|{ OPTION_PART : "1 or more foods (composite)"
  OPTION_PART }o--o| FOOD : "matched to"
  PLAN_VERSION ||--|| TARGET_SET : "targets"
  PLAN_ACTIVATION }o--o| PLAN_VERSION : "activates from a date"
  FOOD ||--|{ NUTRITION_PROFILE : "versions"
  DIARY_ENTRY }o--|| NUTRITION_PROFILE : "snapshot taken from"
  DIARY_ENTRY }o--o| PLAN_VERSION : "logged against"
  MEAL_STATUS }o--|| PLAN_VERSION : "for meal in"
  COFFEE_ENTRY |o--o| DIARY_ENTRY : "linked nutrition"
  WORKOUT_PROGRAM ||--o{ WORKOUT_DAY : "referenced by"
  MEASUREMENT }o--|| USER_PROFILE : "belongs to"
```

`DAY_TEMPLATE`, `MEAL`, `COMPONENT`, `OPTION`, `OPTION_PART` and `TARGET_SET` are **embedded inside** the plan version document, not separate stores. A version is an immutable snapshot that is always read whole, so embedding is simpler and faster (DL-27).

---

## 3. Shared value types

```ts
type Id = string;              // UUIDv7, generated on the device
type DiaryDay = string;        // 'YYYY-MM-DD', the local diary date (see §6)
type Instant = string;         // ISO-8601 UTC, e.g. '2027-01-05T07:12:00.000Z'

interface RecordMeta {
  id: Id; userId: Id;          // single local user in v1
  createdAt: Instant; updatedAt: Instant;
  deletedAt?: Instant;         // soft delete (undo, future sync)
}

// ---- Quantities (PLN-12, NUT-4) ----
type Amount =
  | { kind: 'exact'; value: number }
  | { kind: 'range'; min: number; max: number }        // "2–3"
  | { kind: 'atLeast'; min: number }                   // "at least 2"
  | { kind: 'upTo'; max: number };                     // "up to 2"
type Unit =
  | { kind: 'g' } | { kind: 'ml' }
  | { kind: 'piece'; label: string; gramsPerPiece?: number }          // "2 slices", "2 eggs"
  | { kind: 'household'; id: 'tbsp' | 'tsp' | 'cup' | 'halfCup' | string; label: string; grams?: number };
type Quantity =
  | { kind: 'amount'; amount: Amount; unit: Unit }
  | { kind: 'unlimited' }                               // "as much as you like"
  | { kind: 'unquantified'; text?: string };            // "a portion of fish"

// ---- Nutrients (NUT-1, NUT-2, NUT-6) ----
type NutrientId = 'energyKcal' | 'protein' | 'carbohydrate' | 'fat' | 'fiber' | string; // open for more
type NutrientValues = Record<NutrientId, number | null>;   // null = unknown, never 0
```

Conversion rules (NUT-4): g ↔ ml only with an explicit density; a piece or household unit only with explicit grams (from the plan, the user, or Tzameret's household-unit table). Nothing is converted silently. Without it, the entry keeps the unit as written ("2 slices"), its nutrients are `null` and totals are incomplete; adding the weight is optional (DL-51). Display keeps the written unit and adds grams in parentheses only when known.

---

## 4. Entities

### 4.1 Profile and preferences (PRO-*)

| Entity | Key fields | Notes |
|---|---|---|
| `UserProfile` | `birthYearMonth?`, `heightCm?`, `units: 'metric'\|'imperial'`, `locale: 'he'\|'en'`, `weekStart: 0..6` (default Sunday), `dayStartHour` (default 4) | One record in v1. The onboarding weight and waist become the first `Measurement`s (PRO-2). |
| `GoalChange` | `goal: 'cut'\|'maintain'\|'bulk'`, `effectiveFrom: DiaryDay` | Append-only history (PRO-3). |
| `Settings` | water glass (default 250 ml, DL-48), optional daily water target `waterTargetMl` (HYD-3), coffee types, backup reminder days (default 7), last backup instant, coffee-counts-as-water (default false), measurement intervals (7 / 14 days) | |

### 4.2 Food catalogue (NUT-*)

| Entity | Key fields | Rules |
|---|---|---|
| `Food` | `names: { he?, en? }`, `kind: 'generic'\|'branded'\|'custom'`, `origin: { source: 'tzameret'\|'usda'\|'label'\|'user', sourceId?, datasetVersion? }`, `currentProfileId` | A reference-dataset food is **copied** into the user's database the first time it is used (DL-28). History and backups never depend on a dataset version. |
| `NutritionProfile` | `foodId`, `version`, `basis: { quantity, unit: 'g'\|'ml' }`, `state: 'raw'\|'cooked'\|'dry'\|'prepared'\|'asSold'`, `ediblePortion: boolean`, `nutrients: NutrientValues`, `densityGPerMl?`, `servings: [{ label, amount }]` (the product's own units, `amount` in the basis unit: "bottle" = 250 ml; DL-82), `capturedAt` | **Immutable.** An edit creates `version + 1` and moves `currentProfileId` (NUT-10). The MVP matcher hides `raw`/`dry` (NUT-5). A plan or diary unit word matches a serving by its singular or plural form; "1 unit" means the only serving (DL-82). |
| `FoodMatchMemory` | `normalizedText` → `foodId` | Remembers confirmed import matches (IMP-7). **Not used** (DL-97): the memory is read from the links in plan versions, which every backup already holds; the store stays declared in schema v1 (DL-55). |

The bundled reference dataset (ADR 0005) is a read-only static file, not an IndexedDB store: `public/foods/tzameret.json`, built by `tools/build-foods.mjs` (DL-86). A header (format, source, dataset version, attribution, state names, unit names) and one row per food: `[code, he, en, energyKcal, protein, carbohydrate, fat, fibre, stateIndex, [unitIndex, grams, …]]`, values per 100 g, `null` when unknown. A linked food is copied as a `Food` with `origin: { source: 'tzameret', sourceId: code, datasetVersion }` and one profile (DL-28).

### 4.3 Plans (PLN-*)

| Entity | Key fields | Rules |
|---|---|---|
| `Plan` | `name`, `archivedAt?` | Archive, never hard-delete one that has been used (PLN-5, PLN-9). |
| `PlanVersion` | `planId`, `number`, `status: 'draft'\|'final'`, `basedOnVersionId?`, `source: { kind: 'manual' } \| { kind: 'import', blobId, ocrEngineVersion }`, `instructions: string[]`, `targets: TargetSet`, `dayTemplates: DayTemplate[]`, `lockedAt?` | A `draft` is editable. Activation makes it `final`. Once any diary entry references it, `lockedAt` is set and it can never change (PLN-3). Editing means `duplicateVersion` → new draft (PLN-15). |
| `PlanActivation` | `planVersionId \| null`, `effectiveFrom: DiaryDay` | **Append-only timeline.** The active version for a day is the activation with the greatest `effectiveFrom ≤ day` (PLN-4). `null` means "no plan from this date". |

Embedded inside `PlanVersion`:

```ts
interface DayTemplate { key: string; name: string; weekdays: number[]; meals: Meal[] }   // PLN-10
interface Meal { key: string; name: string; optional: boolean; allowEatenOut: boolean; byPortion?: boolean; components: Component[] } // PLN-11, CHK-14 (default true for lunch only); byPortion: no calorie counting (DL-96)
interface Component {
  key: string; label?: string;
  category?: 'protein' | 'carb' | 'fat' | 'vegetable' | 'dairy' | 'drink' | 'other';    // inferred, editable
  selection: { kind: 'chooseOne' } | { kind: 'chooseN'; n: number } | { kind: 'free' };
  options: Option[]; defaultOptionKey?: string;
}
interface Option {
  key: string;
  parts: OptionPart[];                         // >1 = composite, e.g. "½ cup cottage + vegetables" (PLN-14)
  constraints: Constraint[];                   // PLN-13
  note?: string; footnote?: string;            // e.g. text of a "**" note (IMP-11)
  importInfo?: { sourceLine: string; confidence: Record<string, 'parsed' | 'uncertain' | 'missing'> }; // drafts only
  addedOn?: DiaryDay;                          // added by the user on Today as an alternative (PLN-16, DL-91)
}
interface OptionPart { foodText: string; foodId?: Id; quantity: Quantity; attributes?: { fatPercent?: number } }
type Constraint =
  | { kind: 'maxKcalPerItem'; kcal: number }               // "up to 100 kcal"
  | { kind: 'frequency'; times: number; per: 'day' | 'week' } // "once a week"
  | { kind: 'text'; text: string };
```

**Stable keys (DL-31):** `key`s for templates, meals, components and options are copied when a version is duplicated. That makes it possible to diff versions (PLN-15) and compare adherence across versions.

**Invariants (checked when a draft is finalised):**
- Every weekday 0–6 is covered by **exactly one** day template.
- No field has `missing` confidence (IMP-6). Unquantified is allowed only when explicitly marked.
- `chooseN.n ≤ options.length`. Range `min ≤ max`. Amounts > 0.

### 4.4 Targets (PLN-8, DSH-3, DSH-6)

```ts
interface NutrientTarget { ideal?: number; min?: number; max?: number; source: 'dietitian' | 'manual' }
type TargetSet = Partial<Record<'energyKcal' | 'protein' | 'carbohydrate' | 'fat' | 'fiber', NutrientTarget>>;
```
- `ideal`, `min` and `max` are independent. An ideal outside the acceptable range is valid input, because that is how the dietitian may phrase it.
- Targets live **inside the plan version** (DL-32). A new target means a new version, which is cheap with duplicate + effective date, and history shows which targets were in force on each day. Targets are set on Today from that day (DL-93), and a plan activated with no targets of its own (a new PDF) takes the targets in force on its first day.
- When a nutrient has no target, the **plan-derived range** is computed (not stored): per component, min/max over its options; optional meals contribute 0 to the minimum; any unquantified or unmatched option marks the result `partial`.
- Status: `below` (< min), `inRange`, `above` (> max). The distance to `ideal` is shown separately.

### 4.5 Diary (CHK-*, DIA-*)

| Entity | Key fields | Rules |
|---|---|---|
| `DiaryEntry` | `diaryDay`, `loggedAt: Instant`, `tzOffsetMin`, `kind: 'planned'\|'substitution'\|'unplanned'\|'eatenOut'`, `plan?: { versionId, templateKey, mealKey, componentKey?, optionKey?, partIndex? }` (all keys for `planned`; up to `componentKey` for a `substitution`; the meal only for `eatenOut` and a food added to a meal; absent for a snack, DL-90), `foodId?`, `profileId?` (absent for `eatenOut`), `estimate?: true` (nutrients entered by the user for an eaten-out meal, CHK-14), `foodName` (snapshot), `prescribed?: Quantity` (snapshot), `actual: { quantity: Quantity; grams?: number; ml?: number }`, `fraction?: number`, `nutrients: NutrientValues` (**snapshot for the amount eaten**), `linkedCoffeeId?`, `note?` | The snapshot is computed once and never recomputed (NFR-6). A composite option creates one entry per part (PLN-14). Edit = new snapshot for the new amount from the **same** profile version. Delete = soft delete; undo clears `deletedAt` (CHK-10). |
| `MealStatus` | `diaryDay`, `planVersionId`, `mealKey`, `status: 'skipped'` | Only an **explicit** skip is stored. Everything else is **derived** (CHK-7): `not started` / `partial` / `complete` from planned entries; `eaten out` from an `eatenOut` entry; **`skipped (automatic)`** for a non-optional meal still unmarked after the day ended, in a day with at least one entry (counts as 0); `not needed` for an unmarked optional meal. A day with no entries at all is **no data**: not zero, excluded from averages. |
| `DayRecord` | `diaryDay` (unique), `moves: { componentKey, fromMealKey, toMealKey }[]` (DL-113); later `fullyLogged`, `note?` | CHK-17; CHK-9, CHK-12 later. Entries keep the item's own meal keys; the day shows and counts a moved item in the other meal. |

### 4.6 Body, water, coffee, workouts

| Entity | Key fields | Rules |
|---|---|---|
| `Measurement` | `takenAt`, `diaryDay`, `kind: 'weight'\|'waist'\|'bodyFatPct'\|'muscleMass'`, `value` (kg / cm / % / kg), `device: 'homeScale'\|'seca'\|'tape'`, `site?: 'navel'`, `sessionId?`, `note?` | Trends are computed per `(kind, device)` and never merged (BOD-7). Body fat and muscle mass are optional (BOD-8, Could). |
| `WaterEntry` | `diaryDay`, `at`, `ml` | HYD-1…3. One record per tap or typed amount (1–3000 ml); edits in place, removal is a soft delete. "−" removes the last glass of the usual size, else the last drink (DL-89). |
| `CoffeeEntry` | `diaryDay`, `at`, `typeId`, `name` and `sizeMl` (snapshots), `additions: { foodId, quantity }[]` (DL-111), `diaryEntryId?` | One linked `DiaryEntry` carries the nutrition. Deleting the coffee deletes the link in the same transaction (COF-2, US-9). |
| `WorkoutProgram` | `workouts: [{ key: 'A'\|'B', name, description? }]`, `effectiveFrom` | WRK-1. |
| `WorkoutDay` | `diaryDay` (unique), `value: 'A'\|'B'\|'workout'` ('workout': ticked before A/B, DL-108, DL-114); later `'rest'`, `extra?: { text, minutes? }`, `sessionId?` | No record = "no data" (WRK-2). `sessionId` leaves room for exercises/sets later (WRK-4). |

### 4.7 Files and import

| Entity | Key fields | Notes |
|---|---|---|
| `StoredBlob` | `kind: 'planPdf'\|'pageImage'`, `mime`, `bytes: Blob`, `planVersionId?` | The original PDF and page images (IMP-10); the user can discard them. Included in backups, which makes them larger (optional "without files" export). |

---

## 5. IndexedDB mapping (Dexie, ADR 0007)

| Store | Primary key | Indexes | Typical query |
|---|---|---|---|
| `profile`, `settings` | `id` | — | single record |
| `goalChanges` | `id` | `effectiveFrom` | latest ≤ day |
| `foods` | `id` | `kind`, `origin.sourceId`, `*searchTokens` | search, adopt |
| `nutritionProfiles` | `id` | `foodId`, `[foodId+version]` | current / by id |
| `foodMatchMemory` | `normalizedText` | — | import matching |
| `plans` | `id` | `archivedAt` | list |
| `planVersions` | `id` | `planId`, `[planId+number]` | load one version |
| `planActivations` | `id` | `effectiveFrom` | active version for a day |
| `diaryEntries` | `id` | `diaryDay`, `[diaryDay+plan.mealKey]`, `foodId`, `deletedAt` | **one day** (Today), a range (History) |
| `mealStatuses` | `id` | `[diaryDay+mealKey]` | one day |
| `dayRecords` | `diaryDay` | — | one day |
| `measurements` | `id` | `[kind+device+takenAt]`, `diaryDay` | trend per device |
| `waterEntries`, `coffeeEntries` | `id` | `diaryDay` | one day |
| `workoutPrograms` | `id` | `effectiveFrom` | current |
| `workoutDays` | `diaryDay` | — | range |
| `blobs` | `id` | `planVersionId` | import review |
| `meta` | `key` | — | schema version, install id, last backup |

Queries never scan whole stores on the Today screen: everything is keyed by `diaryDay` (NFR-1).

---

## 6. Time rules (US-13, Q-9)

- **Diary day** = the local date of `(local time − dayStartHour)`. With 04:00, a snack at 00:30 on 6 Jan belongs to 5 Jan. It is computed **once, when the record is created**, and stored.
- Travel or a time-zone change never moves existing records. Only new records use the new zone.
- `loggedAt` is UTC; `tzOffsetMin` keeps the local clock time for display.
- Weeks start on the configured `weekStart`. Monthly summaries use calendar months of diary days.
- Activation dates, goal changes and program changes are `DiaryDay`s, never instants.
- Property-based tests cover the day boundaries around midnight, the day-start hour, and the DST changes for Israel and one other zone.

---

## 7. Versioning and deletion rules (summary)

| Thing | Edit | Delete |
|---|---|---|
| Plan version (draft) | in place | hard delete |
| Plan version (used) | **never**; duplicate → new draft | archive only (PLN-9) |
| Nutrition profile | new version (NUT-10) | never deleted once referenced |
| Diary entry | new snapshot for the new amount, `updatedAt` (DIA-2) | soft delete; purged by "delete all" |
| Measurement, water, coffee, workout day | in place, `updatedAt` | soft delete |
| Everything | — | **Delete all data** (DAT-4): clears every store in one transaction, then confirms |

---

## 8. Backup format (DAT-1, DAT-2, ADR 0008)

```jsonc
// plaintext document (before encryption)
{
  "format": "coolcal-backup",
  "formatVersion": 1,            // bumped on any breaking change; migrations upgrade old backups
  "dbSchemaVersion": 1,
  "exportedAt": "2027-01-05T07:12:00.000Z",
  "appVersion": "0.1.0",
  "includesFiles": false,       // plan PDFs and page images (`blobs`) are not included yet (DL-60)
  "stores": { "foods": [ … ], "diaryEntries": [ … ], … }   // every store except blobs, records as stored
}
// encrypted envelope (the file actually saved)
{ "format": "coolcal-backup-encrypted", "kdf": { "name": "PBKDF2", "hash": "SHA-256", "iterations": 600000, "salt": "<b64>" },
  "cipher": { "name": "AES-GCM", "iv": "<b64>" }, "ciphertext": "<b64>" }
```

The envelope header (format, KDF settings, salt, IV) is passed to AES-GCM as additional authenticated data, so changing it makes decryption fail. A file that declares fewer than 100,000 or more than 5,000,000 iterations is refused before any work (T7).

Restore = size check → decrypt → Zod-validate (strict for existing record types) → migrate → show date and record count → user confirms → replace everything in **one** transaction (T7, T18, DL-62). The same versioned document is the planned contract for a future server (CON-8).

---

## 9. Migrations and schema evolution

- Dexie `version(n).stores(...)` changes stores and indexes; `.upgrade()` calls **pure domain migration functions**. Backup restore uses the same functions.
- Adding a nutrient or an optional field needs no migration (NUT-2): `NutrientValues` is an open record.
- Schema version is tracked at database level (`meta`) and in each backup, not on every record (DL-33).

---

## 10. Owner review (answered 2026-12-14)

1. **Targets inside the plan version** (DL-32): approved.
2. **Day starts at 04:00** (Q-9): approved.
3. **Unmarked meals:** after the day ends, an unmarked meal in a day with other entries counts as **skipped (automatic), 0 kcal**; an entirely empty day is **no data** (DL-35, DL-38).
4. **Composite option** logged as separate entries: approved. **Added:** an "eaten out" action that replaces a whole meal (CHK-14, DL-37).
