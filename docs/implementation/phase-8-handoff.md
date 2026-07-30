# Phase 8 handoff

## Completed scope

- Durable outbox leasing, bounded retries, structured worker logs, and idempotency by `(consumer_name, event_id)`.
- Append-only notification facts and versioned user inbox read projection.
- Rebuildable Campaign progress and transparent basic organization credit projections.
- Platform-only bounded outbox retry/failure monitoring, OpenAPI, compact inbox/operations UI, migration, and worker safety tests.

## Invariants for later phases

1. `outbox_events` is the delivery source; `processed_events` makes every named consumer idempotent. Never mark a row published before all Phase 8 projections succeed.
2. Notifications and processed-event records are append-only. Inbox read state is the only mutable user projection and requires user ownership, expected version, and idempotency.
3. Progress and credit are projections only. They must not mutate frozen commercial, settlement, dispute, ledger, or operation-log facts.
4. Retrying retains the original event payload and audit trail. Recovery changes only delivery metadata with bounded exponential backoff.
5. Phase 7 dispute guards remain in settlement selectors; Phase 8 adds no alternate payout or acceptance path.

## Known limitations

- V1 provides in-app inbox notifications only; email, push, preferences, and external webhooks are deferred.
- Credit is a transparent operational indicator, never a financial eligibility input or ranking algorithm.
- The retry monitor is read-only. Manual replay needs a separately reviewed operational policy and audit design.
