# Phase 9 handoff

## Completed scope

- Platform-only `retryOutboxEvent()` with expected version, idempotency, serializable transaction,
  Domain Event, Transactional Outbox, and append-only operation log.
- Delivery version on `outbox_events`; retries preserve immutable payload and cumulative attempts.
- Retry policy and API contract, release-readiness runbook, operations UI explanation, and tests.

## Invariants

1. A published outbox event is terminal and cannot be rescheduled.
2. A healthy pending event cannot be manually forced ahead of the worker; only a failed or
   expired leased delivery is retryable.
3. Retry clears delivery metadata and schedules now, but cannot decrement attempts or mutate the
   original business event. The explicit retry action itself is separately auditable.
4. Database rollback means application rollback to a compatible image, never migration/data rollback.
