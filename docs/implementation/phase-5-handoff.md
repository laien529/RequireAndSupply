# Phase 5 handoff

## Completed scope

Phase 5 implements explicit commercial-change proposals for Phase 4 classified new requirements,
creator accept/reject decisions, UTC expiry enforcement, additional-escrow gating, atomic effective
transition, commercial-version/price/allocation append-only snapshots, role-filtered commercial
history, API contract, migration, tests, and a minimal history UI.

## Invariants for Phase 6+

1. A Phase 5 proposal is the only path from a Review Issue marked
   `CLASSIFIED_AS_NEW_REQUIREMENT` into a new commercial obligation. Do not change the accepted
   RequirementSnapshot, Submission, ReviewIssueEvent, or the classified issue to express new work.
2. `EFFECTIVE` implies the transaction created a new Commercial Version and append-only Price Items
   and Fund Allocations. Never modify those frozen rows; Phase 6 refunds/corrections must append a
   `REVERSAL` Price Item linked by `source_price_item_id`.
3. `ACCEPTED_PENDING_FUNDING` is not an obligation yet. A successful existing funding callback only
   credits Task escrow; the explicit activation transaction must lock and recheck available funds
   before the new version becomes effective.
4. Use historical Commercial Versions/Price Items/Allocations for release and settlement. Never
   recompute a Phase 5 change from mutable Task requirements or current MCN defaults.
5. Commercial history is role-filtered server-side. Do not rely on UI hiding MCN/creator-sensitive
   price lines.

## Verification performed

- Phase 1–4 synchronized baseline quality gate passed: lint, typecheck, 20 tests, build, and Prisma
  validation.
- Phase 5 policy tests cover classified-source rejection, escrow shortfall calculation over immutable
  allocations, expiry, and terminal-state conflicts.
- Migration `202607280009_phase5_commercial_changes` was applied against the local shared PostgreSQL
  database; Prisma schema validation passed.
- PostgreSQL inspection confirmed all migrations 001–009 and the Phase 5 immutable-source trigger;
  a rolled-back direct update of an existing `price_items` row failed with `price_items is append-only`.
- Isolated runtime flow against a fresh 001–009 database: a brand created a proposal from a
  `CLASSIFIED_AS_NEW_REQUIREMENT` issue; creator acceptance returned
  `ACCEPTED_PENDING_FUNDING` with a `100000`-minor shortfall; after test escrow credit, brand
  activation produced Proposal v3 `EFFECTIVE`, Commercial Version v2, one `EXTRA` Price Item, one
  `100000`-minor Fund Allocation, and Collaboration v2. A repeated activation using the stale
  Proposal/Collaboration versions returned `409 VERSION_CONFLICT`.

## Known limitations and risks

- A scheduled expiry sweep and notifications are intentionally deferred to Phase 8. Decisions and
  activation still enforce expiry in their serializable transaction.
- Phase 6 must add the business actions that append actual `REVERSAL` rows for refunds/arbitration;
  Phase 5 establishes the immutable schema chain but intentionally exposes no refund endpoint.
- The web route is a compact visibility/history surface; authenticated data fetching and richer
  operational UI can be expanded without changing the frozen API contract.
