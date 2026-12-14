# ADR 0003: Hebrew-first RTL UI with English as a switchable second language

- **Status:** Accepted (owner decision, 2026-12-14)
- **Date:** 2026-12-14
- **Related requirements:** CON-5, I18N-1…I18N-5, DAT-7

## Context
Nutrition plans and the owner's daily use are in Hebrew. The owner wants English available too, and may go commercial later. Retrofitting RTL onto an LTR app is expensive: every margin, icon direction and layout assumption has to be revisited.

## Decision
- Hebrew (`he`, RTL) is the default locale. English (`en`, LTR) can be switched in Settings.
- All UI strings are externalised from the first commit.
- CSS uses logical properties only (`margin-inline-start`, `inset-inline-end`…). Physical left/right properties are lint-banned except where needed for symmetric styling.
- Mixed-direction content is wrapped in bidi isolation (`<bdi>`, `dir="auto"`).
- Numbers, dates and units are formatted with `Intl`.
- E2E smoke tests run in both locales.
- Fallback: if English translation lags, Hebrew ships first. The architecture stays bilingual.

## Alternatives considered
| Option | Pros | Cons |
|---|---|---|
| English UI, Hebrew content only | Simpler copy | Poor fit for the owner; expensive RTL retrofit later |
| Hebrew only, hard-coded | Fastest start | Expensive to add English or go commercial later |
| **Hebrew-first, i18n from day one** | Fits the owner; low incremental cost when done from the start | Every string needs a key; two-locale test matrix |

## Rationale
Doing direction-agnostic layout from the start costs little. Retrofitting it costs a lot.

## Trade-offs
Slightly slower UI development (translation keys, two-direction testing).

## Consequences
The Phase 4 wireframes are drawn RTL-first. The dietitian report (DAT-7) is generated in the active locale, Hebrew by default.
