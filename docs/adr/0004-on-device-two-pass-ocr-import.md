# ADR 0004: On-device two-pass OCR for plan import

- **Status:** Accepted
- **Date:** 2026-12-14
- **Related requirements:** IMP-8…IMP-12, PLN-1, PLN-15; risks R2, R3; decision log DL-2, DL-3, DL-20…DL-23, DL-26

## Context
The dietitian's plan arrives as an image-only PDF (embedded JPEG pages, no text layer). It is revised about every two weeks. Health data must not leave the device (Q-6). Phase 2 measured on-device OCR on the real plan, on the PC and on the owner's iPhone.

## Decision
Import uses on-device OCR:
1. Extract the JPEG page images from the PDF with a small byte scanner (no PDF library). Unsupported PDFs get a clear message plus the manual-entry path.
2. **Pass 1:** tesseract.js with `heb`+`eng` on each page.
3. **Pass 2:** for every line that starts with a number, re-read the start of the line with the `eng` model, single-line mode and a digit whitelist. This fixes Tesseract's loss of leading digits in right-to-left lines.
4. Parse into a draft plan. Validate every field. Always show the review screen next to the page image.
5. OCR files (~7.3 MB) are lazy-loaded on the first import, cached for offline use, and can be removed in settings.

## Alternatives considered
| Option | Pros | Cons |
|---|---|---|
| Manual entry only | No OCR code, no download | Slower every two weeks; error-prone typing |
| Cloud OCR / LLM | Likely best on varied layouts | Health data leaves the device; needs a backend or an API key; prompt-injection surface |
| pdf.js rendering + OCR | Handles any PDF | Large dependency that the current plan format doesn't need |
| **On-device two-pass OCR** | Private, offline, measured 100% on numbers | ~7 MB download; tuned to one plan format |

## Rationale
Measured results (details in [research/phase2-ocr.md](../research/phase2-ocr.md)):
- Real plan, PC: numbers 37/37 with two passes (31/37 with one), headings 10/10, separators 100%.
- Owner's iPhone: the same line, number and fix counts as the PC, so the output is the same. **2.5 s in total** for the two-page plan, including model loading.

## Trade-offs
- Tuned to one dietitian's layout. Other layouts may need parser work (R3).
- Page confidence is useless as an error signal, so per-field validation and review are mandatory.
- Adds tesseract.js (Apache-2.0) as a lazy-loaded runtime dependency.

## Consequences
- ~~The plan editor is still built first.~~ Revised 2026-12-15 (DL-65): import and the editor are built together; the review screen is the editor (PLN-1).
- A synthetic image-only fixture is needed in the repository for CI.
- Revisit if the dietitian's format changes, or if the owner opts into cloud extraction later.
