# ADR 0007: IndexedDB via Dexie for local persistence

- **Status:** Accepted
- **Date:** 2026-12-14
- **Related requirements:** NFR-1, NFR-2, NFR-5, DAT-2, DAT-6; risk R1, R8; decision log DL-4

## Context
All user data lives on the iPhone (ADR 0002). Phase 2 compared IndexedDB (Dexie) with SQLite-WASM on OPFS on the owner's iPhone ([research/phase2-storage.md](../research/phase2-storage.md)).

## Decision
Use IndexedDB through Dexie 4, behind the repository and `UnitOfWork` ports (ADR 0006). Request persistent storage on first run.

## Alternatives considered
| Option | Pros | Cons |
|---|---|---|
| Raw IndexedDB API | No dependency | Verbose, error-prone transactions and migrations |
| SQLite-WASM on OPFS | Real SQL, constraints; writes measured faster (51 vs 77 ms per 1,000 rows) | +0.9 MB WASM, needs a worker; newer on iOS; queries were slower here (6 vs 2 ms) |
| **Dexie** | Mature on Safari, transactions, schema versioning, ~30 KB | Not relational: invariants are enforced in the domain, not by the database |

## Rationale
Both options were fast enough on the device. Dexie wins on maturity, size and simplicity. Constraints that SQL would enforce are enforced (and unit-tested) in the domain layer, which is needed anyway for the future server.

## Trade-offs
- No foreign keys or SQL constraints in storage.
- Dexie transactions must not await non-IndexedDB promises (e.g. crypto, fetch). Use cases do all such work before opening the write transaction.

## Consequences
- Acceptance of the platform decision (ADR 0002) still waits for the multi-day durability check.
- SQLite stays a possible future adapter.
