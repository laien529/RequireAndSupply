# Phase 4 — submissions and structured review

Phase 4 implements the immutable content-review loop after a creator accepts a collaboration. It owns `IN_PROGRESS → CONTENT_SUBMITTED → REVISION_REQUIRED → APPROVED_TO_PUBLISH`, and deliberately excludes publication evidence, platform verification, result acceptance, escrow release, refunds, and settlement.

## Delivered behavior

- A creator receives an explicit, 15-minute, object-key-scoped S3-compatible PUT authorization. The URL signs `content-type` and `x-amz-meta-sha256`.
- `submitContent` creates a new immutable Submission version with immutable asset rows. Before the database transaction records an asset, the API signs an S3 HEAD request and checks object existence, byte length, and the metadata SHA-256 against the authorization and request.
- Submission version one is allowed only in `IN_PROGRESS`. An `ISSUE_RESOLUTION` version is allowed only in `REVISION_REQUIRED` and must name the open Review Issues it resolves.
- Merchant review never performs a free-form rejection: `requestRevision` atomically creates a Review Round and one or more structured Review Issues, each optionally linked to an identifier from the frozen Requirement Snapshot.
- A creator resolution only records `RESOLUTION_SUBMITTED`; it never closes an issue automatically. The merchant explicitly verifies, rejects/reopens, or classifies an open issue as a new requirement for a later commercial-change flow.
- `approvePublication` locks the collaboration and all unresolved critical issues, then permits approval only from `CONTENT_SUBMITTED` with zero `CRITICAL` `OPEN`/`RESOLUTION_SUBMITTED` issues.

## Integrity and persistence

- Migration `202607280007_phase4_submissions_reviews` creates explicit Submission, Submission Asset, Upload Authorization, Review Round, Review Issue, and Review Issue Event tables. Submission/asset/round/event records have database append-only triggers.
- Migration `202607280008_phase4_upload_integrity` binds an authorization to an expected SHA-256. A reused object key, expired authorization, wrong creator/collaboration, oversized asset, missing object, byte mismatch, or metadata mismatch is rejected.
- The Docker Compose `minio-init` service creates the configured local object-storage bucket idempotently.
- All write actions use a serializable PostgreSQL transaction, expected version, idempotency key, Domain Event, Transactional Outbox event, and operation log.

## API and UI

The full contract is [phase-4.yaml](../openapi/phase-4.yaml). Primary routes are upload authorization, submission creation, review round creation, explicit issue lifecycle actions, and publication approval.

The baseline web surface now communicates the full creator workflow; the stateful review interface is intentionally backed by these APIs and remains minimal until the product UI phase expands it.

## Deferred work

- New requirements classified in review must become explicit Phase 5 commercial changes; they cannot silently alter the frozen requirement snapshot.
- Phase 6 owns publication records, objective verification, acceptance, release, refund, and settlement.
