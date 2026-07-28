# Phase 3 frozen core contract

## Single-owner transaction boundary

The following are one coupled implementation chain and are not delegated independently: schema migration, selection, commercial preview, and creator acceptance. Each action uses a serializable PostgreSQL transaction, `expectedVersion`, `Idempotency-Key`, Domain Event, Outbox Event, and Operation Log.

## Persistence to add

- `applications`, `invitations`, expanded `collaborations`.
- Append-only `requirement_snapshots`, `commercial_agreements`, `commercial_versions`, `price_items`, and `fund_allocations`.
- Explicit statuses for application, invitation, collaboration, commercial visibility/calculation/earned/refund, and allocation type.

## Acceptance invariants

1. Lock Collaboration, Task, escrow balance, selected capacity, preview, and referenced MCN relation.
2. Verify creator identity, selection expiry, expected version, accepted requirement hash, accepted commercial version/hash, and funded escrow sufficiency.
3. If a preview references MCN, re-check relation `ACTIVE` and `effective_from <= now < effective_to` (or no end). Any suspension, termination, expiry, or future period invalidates the preview.
4. Freeze requirement/commercial snapshots; never read current default MCN fee configuration for a frozen collaboration.
5. Append Price Items and beneficiary-specific Fund Allocations; do not exceed available escrow.
6. Move Collaboration from `SELECTED` to `IN_PROGRESS` and write event/outbox/audit atomically.

## Deferred parallel work

After names and DTO shapes are frozen: UI, OpenAPI wording, and pure price-policy tests may run independently. They must not change the migration, selection service, acceptance transaction, or domain DTOs.
