# ADR 0005: Bundled offline food data, Tzameret first

- **Status:** Accepted (2026-12-15). The data.gov.il terms of use were checked: commercial use and redistribution allowed, source credited, no implied endorsement (DL-6, DL-86).
- **Date:** 2026-12-14
- **Related requirements:** NUT-1…NUT-8, CON-8; Q-10; risk R5; decision log DL-6, DL-7

## Context
The app needs calories and macros for foods eaten in Israel, offline, without revealing what the user eats to a third party.

## Decision
Generate, with a reproducible build script, a pruned snapshot of the Israeli Ministry of Health national nutrition database (Tzameret, data.gov.il dataset `nutrition-database`) and bundle it with the app. Keep the 5 core nutrients, the Hebrew and English names, the source code and the household-unit weights. USDA FoodData Central (CC0) is the secondary source. Manual label entry covers branded products.

## Alternatives considered
| Option | Pros | Cons |
|---|---|---|
| Live API lookups (USDA, Open Food Facts) | Always current | Food searches leave the device; needs network; API key in the client |
| USDA only | CC0, well documented | English names, US foods |
| **Tzameret bundled** | Hebrew names, local foods, household units, offline and private | Licence terms still to confirm; updated rarely; fibre missing for 387 foods |

## Rationale
Measured on 2026-12-14 ([research/phase2-food-data.md](../research/phase2-food-data.md)): 4,624 foods, an open licence in the portal metadata, and **~0.2 MB gzipped** after pruning.

## Trade-offs
- Data is as current as the last build. Updates need a new app release.
- The raw/cooked `state` must be curated, because names only hint at it (DL-7).

## Consequences
- The build script downloads through the data.gov.il datastore API (direct file links redirected to a sign-in page from a script).
- Attribution text goes into the app's About screen (Settings → About), under search results and on a linked food.
- The snapshot is built by `tools/build-foods.mjs` and committed (DL-86); raw and dry weights are ranked last and flagged (DL-87).
- Revisit if the terms change: use is governed by the terms in force when the data was taken.
