# Phase 15 — 报价到期与选择释放

## 已确认边界

Phase 15 implements confirmed D15-1 through D15-7. It closes only a never-
accepted `SELECTED` Collaboration and returns its single application to the
marketplace. It is deliberately neither a cancellation path for accepted work
nor a generic workflow.

```text
active unaccepted selection
  ├─ offer expiry / creator decline / merchant rejects counter / MCN rejects term
  └─ selection expiry without an active offer
       → append selection release
       → NEGOTIATION_CLOSED + application APPLIED + recomputed task capacity
       → merchant must explicitly select again for a new Collaboration and offer
```

The source offer and MCN-term records remain immutable history. A release is
represented by the append-only `collaboration_selection_releases` record, with
its exact reason, prior Collaboration/Application/Task versions, optional offer,
actor-or-worker provenance and release time.

## Zero-money guard

`closeSelectedNegotiation()` locks the Collaboration, Application and Task and
refuses the operation unless all of the following are true:

- Collaboration is still `SELECTED`.
- Its application is still `SELECTED`.
- No Fund Allocation, Payment Stage or Settlement exists.
- No prior selection-release record exists.

Only after those checks does it append the release and atomically update the
business state. It never writes a Commercial Version, Price Item, Financial
Adjustment, `RELEASE_DEBIT`, `REFUND_DEBIT` or escrow balance. All accepted
collaborations, disputes, stages and settlement paths retain their existing
behaviour.

## Explicit and automatic actions

- Creator can decline an initial merchant offer.
- Merchant rejection of a creator counteroffer and direct-MCN rejection of its
  own term automatically close the selection in the same transaction.
- Platform can manually close an elapsed selection window, including one with
  no offer.
- The worker runs a bounded, serializable, `FOR UPDATE SKIP LOCKED` scan every
  30 seconds (20 expired offers, then 20 expired selections). It uses database
  time, marks an elapsed offer `EXPIRED` and executes the same zero-money
  release transition. A concurrent accept/close race has one transaction winner;
  the other rereads the locked state and fails safely.

## API, migration and exclusions

- Migration: `202607290019_phase15_negotiation_release`
- Contract: [`phase-15.yaml`](../openapi/phase-15.yaml)
- Decision authority: [`phase-15-decision-proposal.md`](./phase-15-decision-proposal.md)

This phase does not renew an offer, add a third offer to a Collaboration, select
someone automatically, alter Task escrow, refund or release money, reopen an
accepted collaboration, change MCN terms, or provide clawbacks/reallocation.
