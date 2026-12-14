# ADR 0006: Hexagonal modular monolith with a lint-enforced dependency rule

- **Status:** Accepted
- **Date:** 2026-12-14
- **Related requirements:** CON-8, NFR-11, NFR-12, NFR-13; risk R13; decision log DL-14, DL-29

## Context
v1 is a single-device app with no server. The owner wants a later move to a server and possibly commercial multi-user use without a rewrite (CON-8). The domain logic (units, nutrient math, plan versioning, targets) is the hardest part to get right and must be heavily unit-tested.

## Decision
One deployable app (a modular monolith) in four layers: `domain` (pure TypeScript), `application` (use cases + port interfaces), `adapters` (Dexie, WebCrypto, OCR worker, dataset, platform) and `ui` (React). Dependencies point inward only. An ESLint boundaries rule fails the build on a forbidden import. Only the composition root (`main.tsx`) wires adapters to ports. The UI hears about changes through an application-level `ChangeBus`, not through storage-specific live queries. Details: [ARCHITECTURE.md §4](../ARCHITECTURE.md).

## Alternatives considered
| Option | Pros | Cons |
|---|---|---|
| Components talk to Dexie directly (`useLiveQuery`) | Least code, very reactive | Storage leaks into the UI; a server move means rewriting screens; logic is hard to unit-test |
| State library (Redux/Zustand) as the source of truth, persisted | Familiar | Two sources of truth (memory and IndexedDB); harder transactional guarantees (NFR-5) |
| **Hexagonal layers + ports** | Domain is testable without a browser; adapters are swappable; clear for reviewers | More files and interfaces up front |

## Rationale
It directly serves CON-8 and NFR-12, and it makes the portfolio's architecture visible and checkable. The extra cost is mostly interface definitions.

## Trade-offs
- Some boilerplate (ports, an in-memory adapter for tests).
- Reactivity is coarse (re-query per topic). That is enough at this data size (measured in Phase 2: day queries take milliseconds).

## Consequences
- The integration test suite runs against both the in-memory and the Dexie adapter.
- A future sync adapter implements the same ports. The domain stays unchanged.
