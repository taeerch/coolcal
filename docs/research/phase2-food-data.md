# Phase 2 Spike (c)+(d): Food Data Source — Tzameret and USDA

- **Date:** 2026-12-14
- **Method:** queried the data.gov.il CKAN API (`package_show?id=nutrition-database`) and downloaded the foods table through `datastore_search` into a temporary folder outside the repository. Measured with a short Python script. No personal data was sent.

## Tzameret (Israeli National Nutrition Database) — verified facts

| Item | Finding |
|---|---|
| Publisher | Israeli Ministry of Health, on data.gov.il (dataset `nutrition-database`, "מאגר התזונה הלאומי הישראלי") |
| Licence (portal metadata) | **"Other (Open)"** (`other-open`), no licence URL in the metadata |
| Last metadata change | 2023-03-21 |
| Tables | foods with nutrients per 100 g (CSV, ~1.9 MB); recipes with ingredients; units of measure; **weight per household unit per food** (spoon, cup, slice…); field-structure XLSX files |
| Foods | **4,624** records; Hebrew name for all, English name for 4,623 |
| Nutrients | 74 per food. Our 5 core: energy, protein, carbohydrate, fat (no missing values except carbohydrate in 4 records), fibre (**missing in 387** records → must show "incomplete", NUT-4) |
| Cooked foods | ~1,100 names contain cooked/baked/roasted/fried/steamed words (heuristic count; the `state` field must still be curated) |
| Source mix | the portal says about a third of foods come from USDA and other national databases; a `makor` (source) code is present per record |
| Pruned size | 5 nutrients + IDs + Hebrew/English names: **~1.2 MB JSON, ~0.19 MB gzipped** |

**Download note:** the direct `e.data.gov.il/.../download/*.csv` links redirected to a sign-in page from this client; the `datastore_search` API worked. The build script should use the API (or document a manual download step).

## USDA FoodData Central (from the official download page, not downloaded)
- Public domain / CC0.
- Foundation Foods (Dec 2025): JSON ~6.5 MB unzipped. SR Legacy sizes to confirm on the download page.

## Conclusions
1. **Tzameret is usable as the primary source** (risk R5 largely retired): open licence, Hebrew names, local foods, household-unit weights (useful for "2 tablespoons", PLN-12).
2. **Bundle size is not a concern:** ~0.2 MB gzipped, well under budget. USDA can stay secondary or be added later.
3. ~~To verify before shipping: the exact data.gov.il terms of use.~~ **Verified 2026-12-15** (DL-6, DL-86): commercial use and redistribution allowed; credit the source; no implied endorsement.
4. Fibre gaps and the raw/cooked `state` require curation in the build script (DL-7).
