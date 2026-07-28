# Phase 3 — applications, selection, commercial preview, and acceptance

Phase 3 implements the funded-task marketplace and the transition from a selected creator to an executable collaboration. It is intentionally limited to `SELECTED → IN_PROGRESS`; content submissions, review, publishing, validation, release, refund, and settlement remain later phases.

## Delivered behavior

- Creator-only marketplace query of funded `RECRUITING` tasks with explicit remaining capacity and requirement DTOs.
- Explicit application and invitation actions: apply/resubmit, withdraw, invite/reissue, accept invitation, decline invitation, and select application. Selection atomically creates named `BRAND_OWNER` and `CREATOR_PERFORMER` collaboration participants, reserves capacity, and expires at an explicit UTC timestamp.
- Commercial preview versions are immutable `CommercialVersion` records with a `sha256:` hash and immutable `PriceItem` records. The current MCN relation is a quote input only; its terms are copied to the snapshot and never reread for historical accounting.
- `MCN_COMMISSION` splits the merchant-funded creator fee into creator and MCN beneficiary allocations. An optional fixed `MCN_SERVICE_FEE` is additionally paid by the merchant and leaves creator earnings unchanged.
- Creator acceptance locks the collaboration, task, escrow, current commercial version, and referenced MCN relation in one serializable transaction. It verifies the submitted hashes/version, selection expiry, funded-unreserved escrow, and that the MCN relation is still `ACTIVE` and effective. It then appends a requirement snapshot and beneficiary-specific fund allocations before moving the collaboration to `IN_PROGRESS`.
- Every state-changing Phase 3 endpoint requires `expectedVersion` and `Idempotency-Key`, and writes a Domain Event, Transactional Outbox event, and operation log in its transaction.

## Persistence and invariants

- Migration `202607280004_phase3_collaborations_commercial` introduces application/invitation/collaboration statuses, snapshots, commercial versions, price items, and fund allocations.
- Migration `202607280005_phase3_mcn_relation_reference` adds the explicit collaboration-to-MCN-relation reference.
- Migration `202607280006_phase3_rbac_and_commercial_append_only` protects commercial agreements with the existing append-only trigger and grants `marketplace:apply` to `ORG_VIEWER` and `ORG_ADMIN`.
- Price and allocation amounts are `BIGINT` minor-unit values, passed through API DTOs as decimal strings. Dates use `TIMESTAMPTZ` and ISO-8601 UTC inputs.
- Acceptance reserves all existing allocations for the task when calculating available escrow, preventing two accepted collaborations from spending the same escrow balance.

## API contract

The detailed supplement is [phase-3.yaml](../openapi/phase-3.yaml). The service routes are:

- `GET /api/v1/marketplace/tasks`
- `POST /api/v1/tasks/:taskId/applications`
- `POST /api/v1/applications/:applicationId/withdraw`
- `POST /api/v1/tasks/:taskId/invitations`
- `POST /api/v1/invitations/:invitationId/accept` and `/decline`
- `POST /api/v1/tasks/:taskId/applications/:applicationId/select`
- `POST`/`GET /api/v1/collaborations/:collaborationId/commercial-preview`
- `POST /api/v1/collaborations/:collaborationId/accept`

Commercial preview reads filter price items by the active organization. Creators always receive items that alter their earnings; merchant, MCN, and platform views are restricted by the stored visibility scope.

## Explicit deferrals

- Submission/version storage, structured review issues, and publication workflow are Phase 4.
- Commercial change negotiation is Phase 5.
- Release/refund ledger actions are Phase 6; settlement and per-beneficiary payout attempts are Phase 7.
