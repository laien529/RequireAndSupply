# Phase 16 — Task closure and uncommitted escrow refund: confirmed decision

> Status: **confirmed on 2026-07-29.** D16-1 through D16-6 authorize the
> narrowly-scoped implementation described below. Phase 14 and Phase 15
> uncommitted work remains the read/write baseline and must not be replaced.

## Confirmed boundary

A brand may explicitly close a Task only after every collaboration obligation is
either fully settled or a zero-money negotiation has already been closed. The
Task can then return only genuinely uncommitted escrow to the original funding
source through an asynchronous, idempotent refund flow.

This phase does not cancel an accepted collaboration, refund a frozen
allocation, claw back a completed payout, reallocate a beneficiary, or bypass
an open dispute or the existing arbitration path.

## D16-1 — Eligibility

The close action is brand-only. It locks the Task, escrow balance, accepted
commercial facts, active selections, stages, settlements and refund facts. It
refuses when any Collaboration is `SELECTED`, active, `DISPUTED`,
`PARTIALLY_SETTLED`, or has a failed/retryable settlement or payment-stage line.
Only `SETTLED` and `NEGOTIATION_CLOSED` Collaboration history is compatible
with closure. A Task with no accepted Collaboration may also close once all
selected negotiations are closed.

## D16-2 — Refundable amount

The only refundable amount is the Task's current uncommitted escrow:

```text
fundedAmountMinor - releasedAmountMinor - refundedAmountMinor
```

Before creating a refund instruction, the service verifies that no open Fund
Allocation, Payment Stage, Settlement, Settlement Line, or pending refund can
claim that amount. All values use the Task currency and positive `BIGINT` minor
units.

## D16-3 — Original payment source

Refunds are created as immutable source lots linked to successful
`FundingOrder`s. The provider contract receives the original funding reference;
the deterministic allocation order is oldest successful funding first. A refund
never becomes a generic merchant wallet balance and can never be redirected to
another organization or payment channel.

## D16-4 — Accounting and state

The close action makes the Task `CLOSED` and appends refund instructions; it
does not alter any original payment, Price Item, allocation, settlement,
attempt, or collaboration history. A signed successful provider refund callback
atomically appends a linked `REFUND_DEBIT`, increases
`EscrowBalance.refundedAmountMinor`, records its immutable refund attempt, and
writes a Domain Event, Transactional Outbox event and Operation Log.

## D16-5 — Asynchronous failure and retry

The API does not wait for the provider. A worker executes only pending or
failed refund instructions, each with a stable source-lot idempotency key.
Completed instructions are never sent again. A provider failure is append-only
attempt history and leaves only that instruction retryable; it never reopens a
closed Task.

## D16-6 — Exclusions

There is no accepted-collaboration cancellation, automatic proportional refund,
recipient clawback, MCN/creator netting, cross-Task netting, dispute override,
or mutation of frozen commercial facts. An OPEN dispute, non-terminal stage or
settlement, or any outstanding allocation must be resolved through the existing
Phase 7/13 process before Task closure can be considered.

## Required implementation evidence

- additive migration with append-only refund facts and database constraints;
- explicit close/refund actions with optimistic locking, idempotency,
  serializable transactions, event/outbox/audit facts;
- signed simulated-provider refund callback and bounded retry worker;
- OpenAPI, implementation/handoff documentation, and tests for normal,
  authorization, conflict, idempotency, concurrency and money invariants.
