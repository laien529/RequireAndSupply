# Phase 10 — notification delivery and preferences

## Boundary

Phase 10 adds delivery to the Phase 8 inbox projection. It does not create a new business
source of truth and never changes collaboration, funding, escrow, price, settlement, dispute,
or outbox payload facts.

## Model

- `notifications` remains the immutable in-app notification fact created by the existing outbox
  consumer. The consumer schedules zero or more delivery jobs only after it has inserted that
  fact and its inbox entry.
- `notification_preferences` is a user-owned, versioned aggregate. Its only write is the
  explicit preference replacement action; it requires `expectedVersion`, `Idempotency-Key`, a
  serializable transaction, Domain Event, transactional outbox row, and operation log.
- A missing persisted row is exposed as the default version 1. The first successful update locks
  the owner user, persists version 2, and thereby preserves the same optimistic-concurrency
  behavior as every later update.
- Email defaults enabled and push defaults disabled. Push may be enabled only with an HTTPS
  endpoint. Preferences are evaluated at notification projection time, not retroactively.
- Delivery jobs are mutable operational state (`PENDING`, `RETRY_SCHEDULED`, `DELIVERED`). Each
  external send writes one immutable `notification_delivery_attempt`; retry never edits or
  deletes prior attempts.

## Delivery and recovery

The worker claims at most 20 available jobs with `FOR UPDATE SKIP LOCKED`, increments attempts,
and sends through explicit email/push adapters. Provider requests carry a stable job-scoped
idempotency key. A 2–3600 second bounded exponential retry is used after an error. An old lease
may be reclaimed after 120 seconds; provider idempotency and append-only attempts make that
observable and safe.

`NOTIFICATION_EMAIL_PROVIDER_URL` and `NOTIFICATION_PUSH_PROVIDER_URL` are optional HTTPS
provider ingress endpoints. When absent, the adapters return deterministic simulated receipts so
local delivery lifecycle/recovery is fully exercised without pretending an external message was
sent. A configured provider must respond 2xx; its optional `x-provider-message-id` becomes the
recorded provider reference.

## API and UI

`GET /notification-preferences` returns the caller's preference version and recent, user-owned
delivery status. `POST /notification-preferences` replaces the aggregate with
`emailEnabled`, `pushEnabled`, `pushEndpoint`, and `expectedVersion`. The compact web surface is
at `/notification-preferences`; its authenticated client can wire the documented API directly.

## Invariants

1. Inbox notification facts and delivery attempts are append-only.
2. A failed email/push delivery does not fail, delay, replay, or mutate its originating business
   outbox event. The original outbox remains published once all Phase 8 projections succeed.
3. No preference update can write another user's record; the authenticated user id is the
   aggregate id and idempotency scope.
4. Delivery destinations are captured in a job when projected, providing an auditable record of
   the destination selected under the then-current preference.
