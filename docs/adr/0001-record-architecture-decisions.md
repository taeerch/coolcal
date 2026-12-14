# ADR 0001: Record architecture decisions

- **Status:** Accepted
- **Date:** 2026-12-14

## Context
The project's goals include showing a disciplined engineering process. Decisions made in chat or in someone's head get lost, and reviewers can't evaluate decisions they can't see.

## Decision
Significant technical decisions are recorded as numbered ADRs in `docs/adr/`, using [0000-template.md](0000-template.md). An ADR is never rewritten after acceptance. Instead, it is superseded by a new ADR.

## Alternatives considered
| Option | Pros | Cons |
|---|---|---|
| Decisions in ARCHITECTURE.md only | One place | History and rationale get overwritten |
| Issue tracker discussions | Threaded | Not versioned with the code; hard to find |
| ADRs in the repo | Versioned, reviewable, small | Discipline required |

## Rationale
ADRs are lightweight, live with the code and preserve *why*, not just *what*.

## Trade-offs
Small overhead for each decision.

## Consequences
ADR status moves from *Proposed* to *Accepted* only after owner review and, where relevant, a validating spike.
