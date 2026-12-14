# Phase 2 Spike (b): On-device Hebrew OCR of the Plan

- **Date:** 2026-12-14
- **Privacy:** the real plan was processed only on the local PC, in the git-ignored `private/` folder. This document holds **metrics only**. The ground truth file (numbers per page) is also in `private/`. The browser test used a **synthetic** plan image.
- **Spike code:** `spikes/` (git-ignored, throwaway). Dependencies approved by the owner: tesseract.js 7.0.0, dexie 4.4.7, @sqlite.org/sqlite-wasm 3.55.0.

## 1. Getting the page images out of the PDF (no PDF library)
The plan's pages are embedded **JPEG** images (`/DCTDecode`, 1588 px wide, RGB). A ~25-line byte scanner extracts them directly. Verified: the browser extractor's output is byte-identical to a separate Python extraction for both pages. Limitation: a PDF with non-JPEG images, or with vector text, would need pdf.js (see DL-21).

## 2. Accuracy on the real plan (PC, tesseract.js `heb`+`eng`, default settings)

| Field type | Pass 1 (default) | Two-pass (fix below) |
|---|---|---|
| Meal headings (incl. "if needed" and the Friday title) | 10/10 | 10/10 |
| `/` separators between alternatives | 100% (counted on page 1: 20/20) | same |
| Numbers (quantities, %, kcal caps, ranges, times) | **31/37 (84%)** | **37/37 (100%)** |
| Spurious numbers | 8 (from the logo and the broken leading numbers) | 2 (logo only; the parser ignores the header) |
| Hebrew words | Near-perfect; isolated issues: stray `.` after an underlined heading | same |
| Header logo / footer contact line | Read as text (noise) | Must be filtered (IMP-11) |

### The critical bug: leading digits are lost
Every line that **starts** with a multi-digit number (the rightmost word in RTL) lost all but its last digit: "180 g" became "0 g" and "3–4" became "4" (synthetic examples; the real plan showed the same pattern). Six cases, all of them gram amounts or ranges, which are the most important values in the plan. Numbers in the middle of a line were always correct. The word box of the broken number was 13–19 px wide instead of ~40 px, so the digits are lost at segmentation, not at text assembly. Changing the language order, Hebrew-only, page-segmentation modes 4/6, or preserving spaces changed nothing.

**Fix (two-pass):** for every line whose first word is numeric, re-read a crop of the line start (from the gap after the next word to the right margin) with the `eng` model, single-line mode and a digit whitelist (`0-9 - % .`). This fixed 6/6 on the real plan and 4/4 on the synthetic image, with no false changes. Cost: about +0.2–0.3 s per page on the PC.

## 3. Speed and size

| Measure | PC (Node) | PC (Edge, browser) | iPhone |
|---|---|---|---|
| Model load (first run) | ~1.3 s | 0.7 s | **0.7 s** |
| Page 1 (two-pass) | 1.8 s | — | **1.2 s** |
| Page 2 (two-pass) | 1.0 s | — | **0.6 s** |
| Whole plan, incl. extraction and model load | — | — | **2.5 s** |
| Synthetic page (two-pass) | — | 0.7 s | — |

**iPhone accuracy:** the iPhone run produced exactly the same counts as the PC run: lines 24/20, numbers 33/13 (including header and footer) and leading-number fixes 3/3. The engine is identical and deterministic, so the output is taken to be the same (37/37 on plan numbers). The text itself was not sent from the phone, on purpose.

| Asset | Size (download) |
|---|---|
| OCR engine (one WASM variant is loaded per device) | ~3.8 MB |
| Hebrew model `heb.traineddata` (gzip) | 0.58 MB |
| English model `eng.traineddata` (gzip), used for digits and Latin | 2.9 MB |
| Total OCR download on first import | **~7.3 MB**, lazy-loaded, then cached offline |

## 4. Other observations
- On the synthetic image (Segoe UI font) Hebrew ב was sometimes read as כ. The real plan's font did not show this. **Food-name matching must be fuzzy**, and the review screen stays mandatory.
- Confidence was 89–91 on every page, even when numbers were wrong. **Page confidence is not a usable error signal**; per-field validation (IMP-12) is required.

## 5. Conclusions
1. **OCR import is feasible on the PC.** With the two-pass fix, every structural field (headings, separators, numbers) was correct on the real plan.
2. **iPhone confirmed (2026-12-14): 2.5 s for the whole plan, same results as the PC. Decision: GO for OCR import** ([ADR 0004](../adr/0004-on-device-two-pass-ocr-import.md)).
3. **Tested: the `eng` model is needed.** With `heb` only (both passes), numbers dropped to 34/37 and the digit pass made false changes (12 spurious numbers). The 2.9 MB `eng` model stays; it is lazy-loaded only on import (DL-22).
4. The synthetic image is a good starting point for the repository's OCR test fixture.
