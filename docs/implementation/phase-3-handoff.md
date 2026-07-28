# Phase 3 handoff

## Completed scope

Marketplace applications/invitations, selection/capacity reservation, commercial previews, immutable commercial and requirement snapshots, MCN commission/service-fee quoting, and creator acceptance are complete.

## Critical contract for Phase 4+

1. `CommercialVersion`, `PriceItem`, `FundAllocation`, `RequirementSnapshot`, and `CommercialAgreement` are append-only. Corrections must be new versions or future reversal/refund records; do not update or delete frozen rows.
2. `CreatorManagementRelation.defaultFee*` is only used while generating a preview. Settlement must use the frozen price items and fund allocations, never current relation defaults.
3. A referenced MCN relation is revalidated inside acceptance. A suspension, termination, future effective date, or expiry must return `MCN_RELATION_NOT_ACTIVE_EFFECTIVE`; callers must create a new preview after the relation becomes valid.
4. Allocation amounts reserve escrow at acceptance. Future release/refund code must derive available funds from the immutable allocations/ledger, not from an aggregate campaign amount.
5. Do not add a generic status mutation route. New Phase 4 actions must name their state transition explicitly and carry expected-version/idempotency/event/outbox behavior where critical.

## Verified local flow

Using the local seeded brand, creator, MCN relation, funded task, and signed test JWTs:

1. Creator applied to a `RECRUITING` task.
2. Brand selected the application, which reserved the sole slot.
3. Brand generated a 20% MCN commission preview for a ¥5,000.00 task.
4. Creator accepted the exact preview/hash. The serialized transaction produced `IN_PROGRESS`, creator allocation `400000`, MCN allocation `100000`, merchant payable `500000`, one requirement snapshot, two price items, two allocations, and its event/outbox/audit records.

The initial acceptance attempt also exercised rollback: invalid JSONB array encoding prevented the snapshot insert; no status, snapshot, or allocation was persisted. The implementation now explicitly serializes array snapshots to JSONB and the succeeding transaction completed.

## Next phase

Start Phase 4 with upload authorization and immutable submissions. The source of requirement truth for review linkage is `requirement_snapshots`, not mutable `task_requirements`.
