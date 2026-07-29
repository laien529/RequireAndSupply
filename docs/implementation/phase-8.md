# Phase 8 — asynchronous product capabilities

## Boundary

Phase 8 consumes the existing Transactional Outbox; it does not create a second source of truth for collaboration, settlement, dispute, accounting, or operation audit state.

## Delivery model

The worker claims one unpublished row with `FOR UPDATE SKIP LOCKED`, increments its delivery attempt, then runs every named projection in one serializable transaction. `processed_events` has a unique `(consumer_name, event_id)` key, so a worker crash after a projection commit is safely replayed. Only a successful pass sets `published_at`. Failures clear the lease, retain the error, and schedule a bounded exponential retry (2–256 seconds). A 20-row pass limit and a local run guard prevent one worker pass from monopolizing the database.

## Projections

- Immutable `notifications` and mutable, user-owned `user_inbox_entries` provide an inbox with explicit versioned read acknowledgement.
- `campaign_progress_projections` is recomputed from current campaign/task/collaboration facts for events that resolve to a campaign.
- `organization_credit_metrics` is a transparent score (base 500; settled collaborations +50, verified publications +20, active disputes −80; clamped 0–1000). It stores no money and is not used for financial or eligibility decisions.

## Operations and safety

`GET /admin/operations/outbox` is platform-only and exposes bounded failed rows, pending counts, leases, and retry-attention counts. The worker emits structured success/failure records. Outbox payload and domain-event facts remain immutable; only delivery metadata (`attempts`, lease, retry time, publish time, last error) changes.
