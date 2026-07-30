# Phase 1 — identity, organizations, permissions, and MCN relations

## Delivered boundary

Phase 1 owns users, organizations, memberships, named RBAC, organization context, explicit project participants, and `CreatorManagementRelation`. It deliberately does not create campaigns/tasks, commercial previews, Commercial Versions, Price Items, funding, acceptance, or settlement behavior.

`campaigns` and `collaborations` have minimal identity/version rows solely to preserve real foreign keys for explicit participant roles. Phase 2/3 own their business fields and lifecycle actions.

## Authorization and context

The API verifies an HS256 bearer JWT and looks up the active user in PostgreSQL. A request then supplies `X-Organization-Id`; `OrganizationContextGuard` resolves an active Membership, active organization, and effective RBAC permissions at request time. Permissions are never taken from JWT claims.

The seeded roles are `ORG_ADMIN`, `MCN_MANAGER`, and `ORG_VIEWER`. The relevant permissions are `organization:manage`, `organization:read`, `mcn:relation:manage`, and `campaign:participant:manage`.

## Critical-write guarantees

Organization creation, membership addition/deactivation, participant addition, relation creation, lifecycle actions, and draft fee-rule revision each use:

1. `Idempotency-Key` with request-hash reuse protection;
2. a serializable PostgreSQL transaction;
3. Domain Event + Transactional Outbox Event + append-only Operation Log; and
4. `expectedVersion` where an existing aggregate changes.

The append-only trigger blocks updates/deletes for Domain Events, Operation Logs, and idempotency records. Outbox rows cannot be deleted; publishing metadata is intentionally mutable for a future worker.

## MCN relation lifecycle

```text
DRAFT --activate--> ACTIVE --suspend--> SUSPENDED --terminate--> TERMINATED
  \----------------------------------------terminate----------------> TERMINATED
```

There is no generic status endpoint. A suspended relation is not reactivated: the MCN creates a new draft, which keeps the history explicit. `revise-default-fee-rule` is permitted only in `DRAFT`.

The default fee rule permits `NONE`, percentage basis points, or fixed integer minor units. It is marked `quoteInputOnly` in the API and may be used by Phase 3 to form a preview, never as a historical settlement source. Phase 3 must call `findActiveEffectiveAt` inside acceptance processing; it rejects a non-`ACTIVE`, suspended, terminated, expired, or not-yet-effective relation with `MCN_RELATION_NOT_ACTIVE_EFFECTIVE`.

## Effective-period guarantee

The migration adds a partial GiST exclusion constraint over `(mcn organization, creator organization, relationship type, tstzrange)`, only for `ACTIVE` rows. This is race-safe and protects against overlap even when two activation requests arrive concurrently. An exclusion failure is returned as `MCN_RELATION_EFFECTIVE_PERIOD_OVERLAP`.

## Seed and API contract

Run `DATABASE_URL=... pnpm db:seed` after migration. The seed is idempotent and contains both default-fee examples. The Phase 1 OpenAPI supplement is [phase-1.yaml](../openapi/phase-1.yaml).

## Deferred work

- User-token issuance, identity-provider provisioning, passwordless login, and JWT key rotation.
- Campaign/task creation and participant removal/replacement semantics (Phase 2).
- Commercial preview hash/version, relation snapshotting, Price Items, Fund Allocations, and acceptance validation (Phase 3).
- All payment, settlement, refund, dispute, notification, and worker behavior (Phase 2+).
