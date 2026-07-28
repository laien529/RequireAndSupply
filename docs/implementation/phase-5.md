# Phase 5 — commercial changes

Phase 5 adds an explicit, auditable negotiation path for work that was not part of the frozen
requirement snapshot. It deliberately does not implement publication, verification, acceptance,
refunds, or settlement.

## Boundary and source of truth

- A proposal has one `source_review_issue_id`, and creation accepts only a Phase 4 issue whose
  status is `CLASSIFIED_AS_NEW_REQUIREMENT` for the same Collaboration.
- `RequirementSnapshot`, Submission, SubmissionAsset, ReviewRound, and ReviewIssueEvent are not
  updated. The new requirement text is frozen in `change_proposals.requested_requirements` and in
  the later Commercial Version snapshot.
- A proposal stores integer-minor additional creator and optional MCN service fees, UTC expiry,
  deadline-extension hours, and a version for optimistic concurrency.

## Explicit state actions

```text
Brand: createChangeProposal
  PROPOSED
Creator: acceptChangeProposal
  ├─ available escrow sufficient → EFFECTIVE
  └─ insufficient escrow → ACCEPTED_PENDING_FUNDING
Creator: rejectChangeProposal → REJECTED
Brand: activateChangeProposal (after payment callback credits escrow) → EFFECTIVE
Any decision/activation after expiry → EXPIRED
```

Every mutation uses `expectedVersion`, an `Idempotency-Key`, PostgreSQL serializable transaction,
Domain Event, Transactional Outbox event, and Operation Log. Creator decisions include both the
Proposal and Collaboration expected versions. A stale competing decision therefore cannot change
the same proposal twice.

## Funding and effective transition

Creator acceptance calculates available Task escrow as:

```text
funded − released − refunded − immutable fund allocations
```

If it is short, the proposal becomes `ACCEPTED_PENDING_FUNDING` and returns the exact
`additionalFundingRequired` amount. The brand uses the existing Task funding-order/payment callback
flow for that amount. `activateChangeProposal` locks the proposal, Collaboration, escrow balance,
and allocations in one serializable transaction, recalculates the amount, then atomically:

1. appends Commercial Version `N + 1`;
2. appends `EXTRA` and optional `MCN_SERVICE_FEE` Price Items;
3. appends matching Fund Allocations;
4. advances the Proposal to `EFFECTIVE` and increments the Collaboration version; and
5. persists Domain Event, Outbox Event, and Operation Log with the idempotency result.

No accepted change can become effective before the second check confirms escrow availability.

## Ledger and visibility

`PriceItemType` now includes `EXTRA` and `REVERSAL`. `source_price_item_id` is an explicit link for
future correction/refund flows; the original Price Item is never updated or deleted. The existing
append-only triggers remain active for Commercial Versions, Price Items, and Fund Allocations.
Commercial history filters Price Items by current organization context: creators see all price items
that affect their receivable, brands only their allowed scopes, MCNs their own/creator-agreed scopes,
and platform contexts the complete record.

The minimal web surface at `/commercial-changes` illustrates the source → decision → escrow → new
commercial-snapshot timeline. The API remains the authority for state and visibility.

## API and persistence

- Migration: `202607280009_phase5_commercial_changes`
- API contract: [`phase-5.yaml`](../openapi/phase-5.yaml)
- API: proposal creation, explicit accept/reject, post-funding activation, role-filtered history.

## Deferred work

- Phase 6 owns publication evidence, objective verification, acceptance, releases, refunds, and
  settlement. `REVERSAL` is modelled here but no refund/reversal action is exposed before that phase.
- Expiry is enforced under every decision and activation lock. A background timeout sweeper and
  notifications are Phase 8 work; clients can also display the UTC `expiresAt` immediately.
