# Phase 7 — disputes and operations

## Boundary

Phase 7 adds only the formal exception path after the frozen Phase 6 settlement model. It does not recalculate a collaboration from live Task, MCN, or default-fee data, and it does not begin Phase 8 notification/outbox-consumer work.

## Explicit actions

1. A Collaboration participant opens one `OPEN` Dispute with an immutable statement.
2. A participant appends immutable Evidence while the dispute is open.
3. Opening a dispute changes the Collaboration to `DISPUTED`, blocks each unfinished (`PENDING` or `FAILED`) Settlement Line, and remembers its exact prior retry state in an append-only block record.
4. A platform arbitrator may `releaseSettlement`: append a decision/release record, restore each block's saved retry state, restore the pre-dispute Collaboration status, and close the Dispute as `RESOLVED_RELEASED`.
5. A platform arbitrator may `awardMerchantRefund`: append a decision, a new commercial adjustment version, a `REVERSAL` PriceItem, a FinancialAdjustment, and a linked `REFUND_DEBIT`; unresolved blocked lines stay blocked and the historical Collaboration outcome remains `DISPUTED`.

There is deliberately no generic status endpoint, mutable evidence, settlement-line rewrite, or direct client state write.

## Financial safety

- The refund input uses positive integer `amountMinor`; direction is explicit from the original PriceItem's beneficiary to its merchant payer.
- The source PriceItem must belong to the disputed collaboration; cumulative adjustments cannot exceed it.
- The adjustment cannot exceed `funded - released - refunded` for the Task's same-currency escrow balance.
- Completed Settlement Lines are never blocked, refunded, retried, or reversed by changing their historical records.
- Every critical action runs in a serializable PostgreSQL transaction with expected-version checks, idempotency, a Domain Event, Transactional Outbox record, and Operation Log.

## Worker and operational guards

Both worker selectors exclude Collaborations with an `OPEN` Dispute. The API paths for merchant/automatic acceptance and one-line payout also recheck the active-dispute guard inside their serializable transaction. This prevents a race between case opening and automatic action even before the line-state block is observed.

Platform-only operations reads expose a bounded case queue, a bounded global transaction search over Settlement Lines and Financial Adjustments, and the append-only Operation Log. Case reads are permitted to the affected participant or platform; full operations reads are platform-only.

## Persistence and contract

- Migration: `202607280011_phase7_disputes_operations`.
- API: `docs/openapi/phase-7.yaml`.
- UI: `/operations` summarizes the exception-path safeguards.
- Unit policy tests cover allowed state entry, terminal-state rejection, and blocked settlement status derivation. Service actions are protected by database constraints, append-only triggers, and serializable locks.
