# Phase 17 — 争议与资金终局性可见性

Phase 17 implements the confirmed read-only boundary. It adds a role-filtered
`GET /collaborations/:id/funds-finality` view and a compact operation-guidance
page. It does not create, update, release, refund, settle, block, unblock, or
otherwise mutate a business or financial fact.

## Read model boundary

The API reads the Collaboration status, active dispute, settlement-line
counts, frozen allocation totals and (only for the merchant/platform) Task
escrow totals. Creator and beneficiary organizations receive their own frozen
allocation total but not the merchant escrow position or other recipients'
amounts. Access is restricted to the platform, the task merchant, the creator,
or an accepted beneficiary with an allocation.

## Mandatory guidance

Every response states that:

1. An accepted Collaboration has no cancellation action.
2. A frozen Fund Allocation cannot become uncommitted escrow.
3. A completed payout is final: no clawback, recipient replacement, or
   cross-beneficiary netting exists.
4. A performance exception uses the dispute process. An OPEN dispute blocks
   unfinished lines; the existing arbitration actions remain the sole paths to
   release recorded blocks or create a source-linked, escrow-backed refund.

The view is explanatory only. It neither grants nor invokes an action. Task
closure continues to refund only genuinely uncommitted escrow after all
collaboration obligations are terminal.

## Explicit exclusions

- accepted-collaboration cancellation or mutual termination;
- allocation refunds, proportional automatic refunds, or recipient changes;
- completed-payout clawbacks or netting;
- mixed/multi-stage arbitration or a dispute override;
- new tables, migrations, outbox events, Domain Events, audit events, or
  background workers.
