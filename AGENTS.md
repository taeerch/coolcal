# AGENTS.md — Instructions for AI coding agents

## Project state (update at the end of every session)
- **Current phase:** Phase 3 done (data model approved 2026-12-14). **Phase 4 (UX) drafted:** [docs/UX.md](docs/UX.md) + a clickable prototype on a private design canvas (6 screens, synthetic data; on-plan day = 10 taps with a ✓ checklist; no "complete meal"; charts left → right). Waiting for the owner's final look at the prototype. Phase 2 leftovers in parallel: spike A re-runs around 2026-12-17 and 2026-12-21 (→ accept ADR 0002); data.gov.il terms (ADR 0005). Next: Phase 5 (repo + tooling; ask for approval of each dependency in ARCHITECTURE §7 and TESTING §6).
- **No application code exists yet.** App code starts in Phase 5/6, after the owner approves the design and each dependency.
- Read first: [docs/DECISION_LOG.md](docs/DECISION_LOG.md), [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md), [docs/OPEN_QUESTIONS.md](docs/OPEN_QUESTIONS.md), [docs/FEASIBILITY.md](docs/FEASIBILITY.md), [docs/research/plan-pdf-analysis.md](docs/research/plan-pdf-analysis.md), [docs/adr/](docs/adr/).
- Key decisions: local-first PWA with no backend (ADR 0002, proposed until the durability check); on-device two-pass OCR (ADR 0004); bundled Tzameret data (ADR 0005, proposed); Hebrew-first UI with English switchable (ADR 0003); cooked weights only; server-ready ports and adapters (CON-8).

## Working with the owner
- The owner writes in Hebrew. **Reply in Hebrew** (technical terms may stay in English). Documentation in the repository is in English.
- Work phase by phase. End each phase with: completed work, decisions + rationale, files changed, tests run with actual results, limitations, next steps.
- Explain decisions, present alternatives when meaningful, and separate verified facts from estimates. Never claim something is tested or secure unless it was verified.
- Ask before adding dependencies or making hard-to-reverse changes.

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
