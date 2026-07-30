# Phase 4 handoff

## Completed scope

Phase 4 delivers direct-upload authorization with object integrity verification, immutable Submission versions/assets, Review Rounds, structured Review Issues, append-only Issue Events, creator resolution submissions, merchant verification/rejection/classification actions, and guarded publication approval.

## Invariants for Phase 5+

1. The accepted `RequirementSnapshot` is the review source of truth. A review issue may reference only a requirement identifier in that frozen snapshot. New work must use `classify-new-requirement` and proceed to Phase 5 commercial change negotiation.
2. Submission, SubmissionAsset, ReviewRound, and ReviewIssueEvent records are append-only. A correction always creates a new Submission version or event.
3. A `RESOLUTION_SUBMITTED` issue is not closed. Only the merchant `verify` action yields `VERIFIED`.
4. Phase 6 must require `APPROVED_TO_PUBLISH` before accepting publication evidence. Do not bypass the critical-issue guard.
5. Asset object integrity is checked with S3 HEAD at submission time; keep the object key and SHA metadata immutable for evidence/audit use.

## Verification performed

- API route flow: content upload authorization → signed MinIO PUT (HTTP 200) → signed HEAD verification → immutable Submission → critical Review Issue → issue-resolution Submission → merchant verification → `APPROVED_TO_PUBLISH`.
- A first direct-upload attempt before the bucket existed returned `NoSuchBucket`; no object was accepted. Docker Compose now provisions the configured bucket through `minio-init`, and the repeated authorization PUT succeeded.
- Policy tests cover submission-state transitions and the critical-issue publication guard.

## Next phase boundary

Phase 5 can start as a separate task/window. It should consume Phase 4 only through the frozen requirement snapshot and the explicit `CLASSIFIED_AS_NEW_REQUIREMENT` outcome; it must not modify a review record or introduce a generic workflow endpoint.
