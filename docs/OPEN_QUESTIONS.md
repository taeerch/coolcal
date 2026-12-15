# Open Questions and Unresolved Decisions

Status: **nearly all answered (2026-12-14).** Each open question gives a default. The default will be used if no answer is given.

## Open

| ID | Question | Proposed default |
|---|---|---|
| Q-10 | Israeli food database (Tzameret) as the primary source? | Yes; the data.gov.il terms allow it with credit to the source (checked 2026-12-15, DL-86). USDA secondary. |
| Q-12 | Birth date or age only? | Birth year + month. |
| Q-14 | Coffee counts toward hydration? | No (configurable). |
| Q-15 | Is "COOLCAL" the final name? | Working name. |
| Q-16 | Hosting | Cloudflare Pages. |
| Q-18 | GitHub account available? | Yes. |

## Resolved

| ID | Answer (2026-12-14) | Effect |
|---|---|---|
| Q-1 | No Mac. | PWA (ADR 0002). |
| Q-2 | Real plan PDF provided in `private/`. **It is image-only** (no text layer). | OCR in the MVP; see [research/plan-pdf-analysis.md](research/plan-pdf-analysis.md). |
| Q-3 | Fixed per-meal alternatives (`/`-separated); no exchange units. | `choose_one` per component line. |
| Q-4 | Hebrew UI by default, English switchable. | ADR 0003. |
| Q-5 | One iPhone now; server and possibly commercial later. | CON-8. |
| Q-6 | No external data transfer now; maybe an advanced feature later. | AI extraction stays in the backlog. |
| Q-7 | No targets are written in the plan, but the dietitian gave kcal and protein targets (protein as an ideal value plus an acceptable range). Macro targets should be enterable when the PDF doesn't state them. | Manual targets with ideal + range (PLN-8, DSH-3); plan-derived values only as fallback. |
| Q-9 | Day starts at **04:00** (owner: fine). | DATA_MODEL §6. |
| Q-25 | Data-model review (2026-12-14): targets inside the plan version ✔; day start 04:00 ✔; an unmarked meal in a day that has other entries counts as **skipped (0)** once the day is over, a day with nothing logged is "no data"; composite options logged as separate entries ✔; add an **"eaten out"** action for a whole meal. | CHK-7, CHK-14; DL-32, DL-35…DL-38. |
| Q-22 | The seca device gives body-fat and muscle mass; support is **optional**. | BOD-8 = Could. |
| Q-23 | The Friday template applies to **Friday only**. | PLN-10: default weekday assignment Friday; still configurable. |
| Q-24 | The plan is **dynamic**: it may be revised about every two weeks, or less often, depending on progress and goals. | Plan versioning and fast "duplicate and edit" (PLN-15); OCR import is worth pursuing if Phase 2 accuracy is good. |
| Q-8 | Cooked weights only for now. | NUT-5. |
| Q-11 | Public repo, **no licence (all rights reserved)**. | README licence note. |
| Q-13 | Not applicable: weight is weekly/bi-weekly, so there is no 7-day average. | BOD-4. |
| Q-17 | Moved out of OneDrive; Desktop shortcut. | `C:\dev\coolcal`. |
| Q-19 | **Waist only, at navel level.** | BOD-1. |
| Q-20 | **Home scale weekly + seca analyser every two weeks** (more accurate). | BOD-2, BOD-7 (per-device trends). |
| Q-21 | Dietitian report as **both PDF and Excel/CSV**. | DAT-7. |
| Q-26 | Checking a range logs the **lower** number ("up to": the upper). Ranges get **− / +** instead of ✓, and every quantified item gets − / + for small deviations (e.g. 10 g). | CHK-2, CHK-15, DL-52, DL-54. |
