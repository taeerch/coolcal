# UX: Flows, Wireframes and Accessibility

- **Status:** Phase 4 draft for owner review (2026-12-14).
- **Wireframes:** a clickable low-fidelity prototype with 6 phone screens (390×844), Hebrew RTL and **synthetic data only**. It is a private design canvas owned by the owner (link in the Phase 4 hand-over). It is not stored in the repository, because it needs the canvas runtime. Screenshots go in the README in Phase 9.
- **Related:** [REQUIREMENTS.md](REQUIREMENTS.md) · [DATA_MODEL.md](DATA_MODEL.md) · [DECISION_LOG.md](DECISION_LOG.md) DL-39…DL-41

## 1. Navigation

Four bottom tabs, within thumb reach (NFR-10): **Today · History · Plan · Body**. Settings (backup, language, presets, persistence status) opens from a button in the Today header. Import starts from the Plan tab. The dietitian report starts from History.

## 2. Screens in the prototype

| Screen | Purpose | Requirements shown | Interactive in the prototype |
|---|---|---|---|
| **Today** | Daily checklist (✓) and dashboard | CHK-1, CHK-2, CHK-6, CHK-7, CHK-8, CHK-10, CHK-14, DSH-1…DSH-6, HYD-1, PLN-11 | Check/uncheck options, skip a meal, **"eaten out" checkbox next to lunch**, add water (glass icon, 150 ml) or remove one with "−" and a confirmation; totals, ranges and the **tap counter** update live |
| **Component sheet** | Amount, substitution | CHK-3, CHK-4, CHK-13, NUT-5, NUT-7 | Fraction buttons recompute grams; tabs |
| **History** | Week summary, day list, share | DIA-1, DIA-3, DIA-4, CHK-7 (auto skip, no data), WRK-3, DAT-7 | Day / week / month tabs |
| **Plan editor** | Draft version, diff, targets, day templates | PLN-1, PLN-2, PLN-8, PLN-10, PLN-11, PLN-15, PLN-3 | Show/hide the diff |
| **Import review** | Draft next to the page image | IMP-4, IMP-5, IMP-6, IMP-7, IMP-12 | Page/draft tabs; confirming fields unlocks "continue" only when nothing is missing |
| **Body** | Due banners, per-device weight trend, waist | BOD-1…BOD-4, BOD-7, BOD-8 | Range tabs; optional body composition |

Not drawn (simple forms, designed in Phase 6): onboarding, settings/backup/restore, food editor (label entry), report preview, workout program.

## 3. Key flows

### 3.1 Log an on-plan day (NFR-3: ≤ 15 taps)
Walkthrough on the prototype's synthetic plan (4 meals, 11 components, one optional snack):

| Way | Taps |
|---|---|
| One checkmark per component | **10** (breakfast 4 + lunch 3 + dinner 3; the optional snack isn't needed). A range item is logged with one + instead of one ✓, so the count is the same (DL-54). |

**Result: meets NFR-3 (≤ 15)**, measured with the prototype's live tap counter. App launch, scrolling and water are not counted. A "complete meal" shortcut (3 taps) was prototyped and **removed at the owner's request** (DL-40): a plain checklist is clearer, and unchecking or leaving an item unmarked is enough.

### 3.2 A different amount or a substitute
Small deviation: **+ or −** on the row (**1 tap** per 10 g or per unit, CHK-15). Bigger change: Today → "amount / swap" on the component → sheet: ½ ¾ 1 1½ other → save (**3 taps**). Substitute: sheet → "swap" → search (offline Tzameret, cooked only) → pick (**4 taps**, plus typing).

### 3.3 Eaten out (lunch)
Today → tick **"eaten out"** next to the lunch title (**1 tap**). The lunch items fold away. Optionally "+ estimate". Without an estimate the day shows "incomplete" (DL-37). The checkbox appears only on meals where it is enabled (default: lunch).

### 3.4 New plan from the dietitian (every ~2 weeks)
Plan → "import new PDF" → pick the file → OCR (~2.5 s) → review page by page (only flagged fields need action) → diff vs the previous version → "activate from date". Without a PDF: Plan → duplicate the version → edit → see the diff → activate.

### 3.5 Weekly weigh-in
Body → due banner → enter weight (device preselected) → banner clears.

### 3.6 First run and Settings (built in Phase 6, part 2)
- **Onboarding:** one screen. Language (עברית / English, switches the screen at once), goal (the only required field), units, then optional birth month, height, weight with the scale used, and waist at the navel. "Start" saves everything in one step. If something is missing, the screen scrolls to the first problem and focuses it. Right after saving, the app asks the browser to protect the data (DAT-6).
- **Backup and data** (Settings → "Backup and data"): three panels. *Back up:* last backup date, passphrase twice with a strength hint and a "cannot be recovered" note; "export without encryption" is a checkbox that shows a warning (T4). "Prepare backup file", then "Save or share the file" opens the share sheet (two taps, DL-61). *Restore:* choose a file → passphrase if encrypted → the backup's date, version and record count with a warning and "back up the current data first" → "Restore and replace data" (T18). *Delete all data:* a second confirmation with Cancel focused; afterwards the app returns to onboarding (DAT-4, DL-63). Today shows a reminder banner when the last backup is more than 7 days old (DAT-5).
- **Settings:** opened from the gear in the Today header. Language, goal (applies from today), units, first day of the week, day-start hour (with a one-line explanation), water glass size, and the storage protection status with usage. Each choice is saved immediately.

## 4. Component inventory

| Component | Used in | Notes |
|---|---|---|
| Stepper (− / +) | Today | On every quantified row (CHK-15); **replaces the checkbox** on ranges and bounds ("3–4 slices", CHK-2). Step 10 g / 10 ml or 1 unit; ≥ 44 pt each; `aria-label`s that say what changes ("add 10 g chicken"); the amount between them is announced (`aria-live="polite"`); at 0 the entry is removed |
| Checklist row (✓) | Today | Shows the quantity in the plan's unit, with grams in parentheses only when known: "2 slices (60 g)" (CHK-8); `role="checkbox"` + `aria-checked`; ≥ 48 pt; full-width; tapping again unchecks it, which is the undo (CHK-10); "choose one" groups uncheck siblings |
| Meal card + status pill | Today, History | States: not started, partial, complete, skipped, skipped (automatic), not needed, eaten out; **text + colour**, never colour alone |
| Target bar | Today | Fill from the start edge, range band, ideal marker, source label, status text |
| Bottom sheet with tabs | Amount / swap / eaten out | Opens over Today; "close" always visible |
| Segmented tabs | History, Import, Body, sheet | `role="tab"`, `aria-selected` |
| Day row with tags | History | Tags for skipped, eaten out, no data, workout |
| Field review card | Import | Parsed / check / missing, each with a text badge and a border |
| Diff list | Plan | Changed / added / removed, with text labels (not colour only) |
| Line chart (in-house SVG) | Body | One series per device, solid vs dashed, text alternative |
| Due banner | Body (and Today later) | Link to the matching entry form |
| Water buttons | Today | Glass icon (add 250 ml) and "−" (remove one, **confirmation dialog**), 52 pt each, with `aria-label`s; "−" disabled at 0 |
| Confirmation dialog | Today (water) | `role="alertdialog"`; the destructive action is labelled "remove", with "cancel" beside it |
| Primary / secondary button, text field | Everywhere | 44–48 pt high |

## 5. Visual direction (low-fi, to refine in Phase 6)
Light neutral ground, dark ink text, **one teal accent** for actions and "done", amber for "check / partial", rust for "missing / above range". Rubik in the prototype; the app uses the system fonts (DL-44). Cards with 14 px radius. No decorative imagery.

## 6. Accessibility checklist (NFR-9, WCAG 2.2 AA)

- [ ] Touch targets ≥ 44×44 pt (the prototype uses 44–48 px).
- [ ] Text contrast ≥ 4.5:1, including small grey labels (the prototype's greys are #4A5752 / #33403B on white).
- [ ] States never rely on colour alone: every pill, tag and badge has text; the chart series differ by solid vs dashed.
- [ ] Real controls: `<button>`, `<a>`, `<input>` + `<label>`; tabs with `role="tab"` / `aria-selected`; toggles with `aria-pressed` / `aria-expanded`.
- [ ] VoiceOver: every icon-only control has a label; charts have a text summary.
- [ ] Dynamic Type up to 200%: layouts wrap (chips and buttons use `flex-wrap`), no fixed heights on text.
- [ ] RTL: logical CSS only; mixed Hebrew/numbers wrapped in `<bdi>` (I18N-3); English layout checked in E2E.
- [ ] Reduced motion respected; no essential animation.
- [ ] Focus is visible and moves into a sheet when it opens, back when it closes.

## 7. Owner decisions on the prototype (2026-12-14)
1. **No "complete meal" button.** Today is a checklist with checkmarks (DL-40).
2. **Charts run left → right** (oldest on the left) in both languages (DL-39).
3. **Water:** a 250 ml glass (was 150 ml; changed by the owner on 2026-12-15, DL-48), shown as a glass icon without text (HYD-1).
4. **Eaten out:** a checkbox next to the lunch title only, not a separate screen (CHK-14, DL-37).
5. **No "undo last action" button.** Tapping again reverses a checkmark. Water has a "−" with confirmation (DL-42).
