# Research: Structure of a Real Dietitian Plan PDF

- **Date:** 2026-12-14
- **Input:** one real plan PDF (2 pages), stored only in the git-ignored `private/` folder.
- **Privacy:** this document describes **structure only**. It contains no plan content, names or contact details. All examples below are **synthetic**.

## 1. File-level findings (verified)

| Finding | Evidence | Implication |
|---|---|---|
| **Image-only PDF**: no text layer | Text extraction (`pdftotext`) returns 0 characters; the content streams have no text-show operators; each page has exactly one embedded image | **OCR is mandatory** → IMP-8 promoted to Must |
| Generated digitally, not a phone scan | Producer is a JavaScript PDF library; images are 1588×2244 px (~190 dpi on A4); clean, straight, uniform background | Good OCR conditions: no skew or lighting problems |
| Single column, RTL Hebrew; Latin only in contact details | Visual inspection | Tesseract `heb` model; Latin model needed only for occasional brand names |
| Logo header and contact footer on every page | Visual inspection | Parser must ignore them (IMP-11); real files must never be committed |

## 2. Content structure (synthetic examples)

| Pattern | Synthetic example | Data-model implication |
|---|---|---|
| General instructions before the meals (sleep, drinks) | "Drink tea mostly, coffee not every day" | Free-text `instructions` on the plan version (PLN-7) |
| Underlined meal headings ending in `:` | `ארוחת בוקר:` | Reliable delimiter for the parser |
| **One line = one component**; macro category is *implicit* (not labelled) | `2 slices bread / 1 pita (up to 100 kcal)` | Component category is optional/inferred; the user can set it during review |
| Alternatives separated by `/` | `150 g cooked chicken / tofu / lean beef` | `choose_one` selection rule. **No exchange units** (Q-3 answered) |
| A quantity can apply to a whole list of alternatives | "150 g cooked X / Y / Z" | The parser carries a leading quantity over to following options. This needs review. |
| Quantity kinds: grams *after cooking*, counts (eggs, slices), spoons, ranges ("2–3"), minimums ("at least 2"), "as much as possible", unquantified ("a portion of fish") | — | PLN-12 quantity kinds; never coerce to a number |
| Item constraints: calorie caps per item, fat-percentage descriptors (0%, 5%, 28%) | "yogurt 5%", "pita up to 100 kcal" | PLN-13 attributes; the food match must respect the stated percentage |
| Frequency limits | "mayonnaise once a week" | PLN-13 weekly counter (Should) |
| Composite options | "½ cup cottage + vegetables" | PLN-14 composite options |
| **Optional meal** ("if needed") | `ארוחת ביניים: אם צריך` | PLN-11 |
| **Day variants**: a second page for a specific weekday, with a different meal set (incl. a festive dinner with loose guidance) | "Friday: …" | PLN-10 day templates mapped to weekdays |
| Footnote marked `**` listing permitted cuts | "** permitted lean cuts: …" | IMP-11: footnotes attached as notes to referencing options |
| **No explicit daily kcal/macro targets** | — | Q-7 answered: targets are plan-derived only and often **partial** (DSH-6) |
| Vegetables as counts/minimums, unquantified by weight | "at least 2 vegetables" | Vegetables logged as servings; nutrient contribution small but **not zero** |

## 3. Implications summary

1. OCR moves into the MVP. Phase 2 must measure field-level accuracy (headings, numbers, units, `/` separators) on the real file, locally.
2. The data model needs **day templates, optional meals, quantity kinds, constraints and composite options** in addition to the original meal → component → option hierarchy.
3. Dashboard targets are mostly **partial ranges**. The UI must make that obvious rather than hide it.
4. A manual editor with the page image alongside remains the fallback, and may be competitive given the plan is about 2 pages.

## 4. Next steps (Phase 2)
- Build a **synthetic** image-only fixture that mimics this layout (for the repository and CI).
- Run tesseract.js (`heb`) locally on the real file and record accuracy per field type. Record only metrics, not content.
- Prototype the line parser against the OCR output.
