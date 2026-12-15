# AGENTS.md — Instructions for AI coding agents

## Project state (update at the end of every session)
- **Current phase:** Phase 6 (MVP build) in progress: parts 1–3 (domain core; storage, onboarding, settings; encrypted backup/restore, delete-all, backup reminder) done 2026-12-15. Pending for part 3: the owner's iPhone check of share → Files → restore (DL-61). Part 4 (plan model) and part 5 (PDF import: OCR assets in `/ocr` from `tools/ocr-assets.mjs`, parser; the draft opens as the menu and is edited in place, DL-74; drafts and plans can be deleted, DL-73) done 2026-12-15. The owner's first real import on the iPhone worked; her feedback led to DL-72…DL-74. Part 6, first slice (Today checklist: one tap per option, − / +, skip, eaten out, earlier days; DL-75) done 2026-12-15. Owner feedback round after part 6 (DL-77…DL-81: list footnotes split an item, "+ vegetables" becomes its own item, edits reach the same item on Friday, a one-line activation error with red marks, greyed "choose one" options after the portion is ticked) done 2026-12-15. Part 7, first slice (products from a label linked to plan items, per-portion limits, calories on Today; import and amount fixes; DL-82…DL-84) done 2026-12-15; DL-85 (OCR of small-print footnotes) open. Part 7, second slice (the national food database in `public/foods/tzameret.json`, rebuilt by hand with `tools/build-foods.mjs` and committed; offline search in the item editor; DL-86…DL-88) done 2026-12-15. Water on Today (HYD-1…HYD-3) moved up by the owner and done 2026-12-15 (DL-89). Next: substitutions and unplanned foods on Today, remembered matches, filling missing nutrients (ROADMAP). **Owner priority: upload the PDF and get a ready plan** (DL-65). Run tests through `npm test` / `npm run coverage` (they start Vitest from `C:\…`): plain `npx vitest` from a folder spelled `c:\…` fails every file with "reading 'config'" (DL-53). Repo: the owner's personal GitHub `taeerch/coolcal` (DL-45). Every push to `main` runs CI and deploys to https://coolcal.taeerc.workers.dev (Cloudflare Workers static assets, DL-47; [DEPLOYMENT](docs/DEPLOYMENT.md)). Phase 2 leftovers: spike A re-runs around 2026-12-17 and 2026-12-21 (→ accept ADR 0002). ADR 0005 accepted (data.gov.il terms checked 2026-12-15).
- **App code:** domain core, on-device storage (Dexie), onboarding, settings and backup/restore exist; feature screens follow in the ROADMAP order. Run `npm run check` before proposing a commit.
- Read first: [docs/DECISION_LOG.md](docs/DECISION_LOG.md), [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md), [docs/OPEN_QUESTIONS.md](docs/OPEN_QUESTIONS.md), [docs/FEASIBILITY.md](docs/FEASIBILITY.md), [docs/research/plan-pdf-analysis.md](docs/research/plan-pdf-analysis.md), [docs/adr/](docs/adr/).
- Key decisions: local-first PWA with no backend (ADR 0002, proposed until the durability check); on-device two-pass OCR (ADR 0004); bundled Tzameret data (ADR 0005); Hebrew-first UI with English switchable (ADR 0003); cooked weights only; server-ready ports and adapters (CON-8).

## Working with the owner
- The owner writes in Hebrew. **Reply in Hebrew** (technical terms may stay in English). Documentation in the repository is in English.
- Work phase by phase. End each phase with: completed work, decisions + rationale, files changed, tests run with actual results, limitations, next steps.
- Explain decisions, present alternatives when meaningful, and separate verified facts from estimates. Never claim something is tested or secure unless it was verified.
- Ask before adding dependencies or making hard-to-reverse changes.
- **Never commit or push without the owner's approval.** First show her the exact commit message, the author identity and the list of files; for a push, also the remote URL.

## Privacy rules (non-negotiable)
- `private/` holds the owner's real plan PDF and personal data. **Never commit it, and never copy its content** (foods, quantities, names, contact details) into docs, tests, commits or external services. Describe structure only, with synthetic examples.
- Test fixtures must be synthetic.
- No secrets in the repository. No personal data sent to external services.

## Engineering conventions (to be expanded in Phase 5)
- TypeScript strict; domain layer has no UI or storage imports.
- Every requirement has a stable ID (e.g. `CHK-3`). Reference IDs in tests and ADRs.
- Significant decisions → a new ADR in `docs/adr/` using the template.
- **Every problem, open question or dilemma** (product, architecture, implementation or process) gets an entry in [docs/DECISION_LOG.md](docs/DECISION_LOG.md): problem, options, decision, why, trade-off, status, plus an "in one sentence" explanation. Owner requirement: the log must let her explain the project's dilemmas later. Add the entry when the problem appears, not only when it is solved.
- Keep docs consistent with reality and update CHANGELOG.md for significant changes.
