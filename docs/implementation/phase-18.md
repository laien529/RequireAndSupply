# Phase 18 — 争议终局可见性与人工运营指引

Phase 18 implements the confirmed read-only boundary. The platform-only
`GET /admin/disputes/:id/finality` view combines the immutable dispute state,
Task escrow exposure, frozen allocation total, existing merchant-refund
adjustments, and generic/staged settlement-line counts.

It labels the following outcomes as manual-only: mixed arbitration, residual
fund disposition after a merchant-refund decision, allocation refunds,
recipient replacement, clawbacks, netting, and automatic release or
reallocation. The returned escrow value is a current balance summary, not a
new refund entitlement calculation.

The endpoint does not lock rows, write an event, alter a dispute, create a
financial adjustment, or invoke an existing arbitration action. Existing
`release-settlement` and `award-merchant-refund` semantics remain unchanged.
