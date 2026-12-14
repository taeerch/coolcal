# ADR 0002: Local-first Progressive Web App with no backend

- **Status:** **Proposed.** Owner confirmed Q-1 (no Mac) and Q-5 (one iPhone, server later) on 2026-12-14. Acceptance is pending only the Phase 2 storage-durability spike.
- **Date:** 2026-12-14
- **Related requirements:** CON-1, CON-2, CON-3, NFR-4, NFR-7, NFR-14, DAT-1…DAT-6

## Context
The app targets one user on an iPhone. Development happens on Windows. Recurring cost should be $0. The app holds personal health data that should not leave the device by default. No requirement needs a server.

## Decision
Build a PWA that stores all data on the device (IndexedDB, behind repository ports). Host it as static files on a free HTTPS host and install it via Safari's "Add to Home Screen". There is no backend, no authentication and no remote database in v1.

## Alternatives considered
| Option | Pros | Cons |
|---|---|---|
| Native SwiftUI | Durable storage, HealthKit, iCloud backup | Needs a Mac; $99/yr or a 7-day re-sign cycle |
| React Native / Flutter | Near-native | iOS build still needs a Mac or a paid build service; more toolchain |
| Cloud-backed web app | Durable, multi-device | Server holds health data; auth, secrets and cost; larger attack surface |
| **Local-first PWA** | $0, Windows-friendly, private, offline, small attack surface | Storage durability on iOS is best-effort; no HealthKit |

## Rationale
It meets every hard constraint and removes whole classes of threats (server breach, auth flaws, secret leakage).

## Trade-offs
- Durability depends on browser storage and on user backups.
- No HealthKit or native widgets.
- iOS PWA capabilities can change with OS updates.

## Consequences
- Backup/restore becomes an early, tested feature (ROADMAP step 3).
- Every record carries `userId` and a sortable UUID, so a sync layer can be added later (FEASIBILITY §7).
- To revisit if Q-1 = Mac available + paid account, or Q-5 = multiple devices needed.
