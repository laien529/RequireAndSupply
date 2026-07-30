# Phase 12 handoff

## Completed scope

- Rebuildable `marketplace_task_search_projections` with an initial migration backfill and an
  idempotent `marketplace-task-search-projection` consumer on the existing transactional outbox.
- Creator-only `GET /marketplace/task-matches`, accepting explicit title, currency, BIGINT
  minor-unit fee range, requirement-type, and bounded-limit filters.
- Deterministic newest-projection ordering and per-result `matchedCriteria`,
  `lastEventOccurredAt`, and `projectionUpdatedAt` for explainability/freshness.
- Compact marketplace UI, Phase 12 OpenAPI, policy tests, implementation documentation, and
  local migration deployment.

## Invariants for later phases

1. The search projection is rebuildable/read-only: it cannot create applications, select a
   creator, change task availability, or become a source of truth for escrow or collaboration.
2. The task must appear recruiting, escrow-funded, and have a positive projected slot count,
   but existing application/selection transactions remain the final authority for capacity,
   permission, idempotency, and optimistic locking.
3. Matching means only an intersection of caller-supplied filters. No credit metric is read,
   returned, filtered on, ranked on, or used for automatic decisions.
4. The new consumer uses the existing `(consumer_name, event_id)` deduplication and publishes
   an outbox event only after every projection succeeds. It never changes event payloads or
   Phase 8–11 delivery semantics.

## Validation completed

- Local migration `202607290016_phase12_search_projections` deployed with `pnpm db:deploy`.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` (44 tests), `pnpm build`, `pnpm prisma:validate`,
  and `git diff --check` passed after the local build dependency was satisfied.
- API search-policy tests cover BIGINT-only fee bounds, invalid/filter-range rejection, explicit
  requirement-type matching, and the absence of `organization_credit_metrics` from the query.

## Known limitations and next decision

- Search is eventually consistent by design: writes appear once the existing outbox consumer
  finishes. API freshness fields expose that boundary.
- V1 has no creator-profile facts, so Phase 12 deliberately does not infer suitability or
  produce creator recommendations. Any profile/recommendation expansion needs a separately
  recorded product/privacy decision.
- The next roadmap item, Phase 13 multi-stage payments, has an explicit product and funds
  decision gate. Do not start it automatically.
