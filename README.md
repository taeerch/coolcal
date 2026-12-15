# COOLCAL — Personal Nutrition & Fitness Tracker

> **Status: Phase 6 (MVP build) in progress.** Done: domain core, on-device storage, onboarding, settings, encrypted backup/restore with delete-all, PDF import (the dietitian's plan, read on the device, opened as the menu and edited in place) and the daily checklist (first slice). Next: the food catalogue, for calories and foods outside the plan.

A planned mobile-first, privacy-preserving app that turns a dietitian's nutrition plan into a fast daily checklist and keeps a reliable history of intake, body measurements, hydration, coffee and workout adherence.

## Development

Requires Node.js 22 or later.

```sh
npm ci              # install exact versions from the lockfile
npm run dev         # local dev server
npm test            # unit and component tests
npm run check       # everything CI runs: lint, types, format, coverage, build, bundle size
```

All test data is synthetic. Real plans and personal data live only in the git-ignored `private/` folder.

## Documentation

| Document | Purpose | Status |
|---|---|---|
| [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) | SRS: functional and non-functional requirements, user stories, acceptance criteria, MVP scope | Draft |
| [docs/OPEN_QUESTIONS.md](docs/OPEN_QUESTIONS.md) | Clarification questions and unresolved decisions | Awaiting answers |
| [docs/FEASIBILITY.md](docs/FEASIBILITY.md) | Architecture and stack comparison, data sources, PDF approaches, costs, risks | Preliminary |
| [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) | Preliminary security and privacy assessment | Preliminary |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Phases, MVP build order, post-MVP backlog | Draft |
| [docs/research/](docs/research/) | Research findings (e.g. plan PDF structure analysis) | Ongoing |
| [docs/adr/](docs/adr/) | Architecture Decision Records | 0001, 0003 accepted; 0002 proposed |

## Proposed repository structure

Items marked *(planned)* are created in the phase noted. Nothing is added before it reflects real work.

```
coolcal/
├── README.md
├── AGENTS.md                 (planned, Phase 5) instructions for AI coding agents
├── CONTRIBUTING.md           (planned, Phase 5)
├── SECURITY.md               (planned, Phase 5)
├── CHANGELOG.md
├── LICENSE                   (planned; licence choice is Q-11)
├── .env.example              (planned, Phase 5; likely near-empty: no runtime secrets)
├── .gitignore
├── docs/
│   ├── REQUIREMENTS.md
│   ├── OPEN_QUESTIONS.md
│   ├── FEASIBILITY.md
│   ├── THREAT_MODEL.md
│   ├── ROADMAP.md
│   ├── ARCHITECTURE.md       (planned, Phase 3)
│   ├── DATA_MODEL.md         (planned, Phase 3; includes the ERD)
│   ├── TESTING.md            (planned, Phase 3)
│   ├── DEPLOYMENT.md         (planned, Phase 5/8)
│   ├── UX.md                 (planned, Phase 4; flows and wireframes)
│   └── adr/
├── src/                      (planned, Phase 5)
│   ├── domain/               pure TS: entities, units, nutrient math, plan rules (no I/O)
│   ├── application/          use cases + port interfaces
│   ├── adapters/             persistence, pdf, food-catalogue, crypto, clock
│   ├── ui/                   React components, screens, i18n
│   └── workers/              pdf / OCR web workers
├── scripts/                  reproducible food-dataset build, etc.
├── tests/
│   ├── fixtures/             SYNTHETIC plans and data only
│   ├── e2e/                  Playwright (WebKit)
│   └── ...                   unit/integration tests sit next to source
├── public/                   icons, manifest, _headers
└── private/                  git-ignored: real PDFs, personal exports (never committed)
```

## Licence
All rights reserved. No open-source licence is granted at this time (decision Q-11).

## Privacy note
This repository must never contain real nutrition plans, measurements, exports or credentials. See [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md).
