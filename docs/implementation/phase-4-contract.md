# Phase 4 frozen core contract

## Scope and transaction boundary

Phase 4 owns immutable creator submissions and structured merchant review only. It advances a collaboration through `IN_PROGRESS → CONTENT_SUBMITTED → REVISION_REQUIRED → APPROVED_TO_PUBLISH`; it does not submit publications, verify platforms, accept results, release escrow, or settle funds.

Every state-changing action uses a serializable PostgreSQL transaction, `expectedVersion`, `Idempotency-Key`, a Domain Event, Transactional Outbox event, and Operation Log.

## Explicit actions

1. `authorizeSubmissionUpload()` issues a short-lived, object-key-scoped upload authorization for the creator of an `IN_PROGRESS` collaboration.
2. `submitContent()` creates a new immutable Submission version and Submission Assets, then moves the collaboration to `CONTENT_SUBMITTED`.
3. `requestRevision()` creates a Review Round and one or more structured Review Issues in the same transaction, then moves the collaboration to `REVISION_REQUIRED`. A free-form rejection is forbidden.
4. `submitIssueResolution()` creates a later immutable Submission linked to the unresolved issues; it records append-only `RESOLUTION_SUBMITTED` events but does not close issues automatically.
5. `verifyReviewIssue()` and `rejectIssueResolution()` are explicit merchant actions. Only verification closes the issue.
6. `approvePublication()` permits `CONTENT_SUBMITTED → APPROVED_TO_PUBLISH` only if no `CRITICAL` issue is open/in-progress/resolution-submitted.

## Immutability and authorization

- Submission rows, Submission Assets, Review Rounds, and Review Issue Events are append-only. A correction creates a new Submission version or new Issue Event.
- Each submission is linked to the frozen `RequirementSnapshot` accepted in Phase 3. Review issues may reference a snapshot requirement identifier; a requirement not present in that snapshot must be classified as a future commercial change, never used as a hidden revision demand.
- Creator can see and resolve own collaboration issues. The campaign-owning brand can open/verify/reject issues. No organization type alone authorizes access.

## Approval guard

Approval locks the collaboration and its issue rows. It checks expected version, current `CONTENT_SUBMITTED` state, and absence of unresolved `CRITICAL` issues. The check is repeated in the same transaction that updates the collaboration.
