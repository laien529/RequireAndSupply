# Phase 7 handoff

## Completed scope

- formal Dispute aggregate, append-only participant evidence, platform arbitration decision, and role-limited case read;
- atomic blocking of unfinished settlement lines with immutable saved retry states;
- explicit platform release restoring the saved line states, and an escrow-backed merchant refund path with appended FinancialAdjustment, reversal PriceItem, commercial-adjustment version, and refund ledger entry;
- active-dispute guards in manual acceptance/payout paths and both Worker selectors;
- bounded platform operations case queue, transaction search, and append-only operation-log view;
- migration, OpenAPI contract, compact operations UI, policy tests, and Phase 7 documentation.

## Mandatory transfer before Phase 8

Phase 1–7 are checkpointed in commit `f28eb0f` on branch `codex/phase7-handoff`. A new task/worktree must create its own Phase 8 branch from this exact commit, never from the repository's Phase 0 default branch. First verify that `phase-7.md`, this handoff, `apps/api/src/disputes/`, `docs/openapi/phase-7.yaml`, and migration `202607280011_phase7_disputes_operations` are present; only then install dependencies and run the gate. [`handoff-transfer.md`](./handoff-transfer.md) remains the required fallback for a future Phase whose accepted state has not yet been committed.

## Invariants for Phase 8+

1. Never mutate `dispute_evidences`, `arbitration_decisions`, block/release rows, `financial_adjustments`, PriceItems, FundAllocations, Settlement snapshots, Settlement Lines' immutable fields, or payout attempts. Corrections only append new records.
2. Do not relax the `OPEN` dispute guards in `PublicationsService` or `SettlementWorkerService`. A worker must exclude open disputes even though blocked lines are also excluded by status.
3. A `COMPLETED` Settlement Line already has a `RELEASE_DEBIT`; no dispute/retry/adjustment may pay it again. Refunds are only possible from current un-released escrow and must append `REFUND_DEBIT` linked to its FinancialAdjustment.
4. `releaseSettlement` is the only path that restores blocked lines, and restores the immutable `blocked_from_status` rather than assuming `PENDING`.
5. `awardMerchantRefund` intentionally leaves unfinished lines blocked and the Collaboration status `DISPUTED`. A future product policy for residual funds needs a new explicit arbitration action and append-only accounting design; do not silently release, cancel, or rewrite those lines.
6. Phase 8 may consume the written outbox events idempotently, but must not add a second source of truth for dispute state or operation audit.

## Known limitation / explicit next decision

V1 Phase 7 supports platform `releaseSettlement` and a single escrow-backed `awardMerchantRefund` adjustment. It does not yet model recipient clawbacks after an already completed payout, partial reallocation to a different beneficiary, or a second/multi-stage arbitration decision. Those need a separately approved financial policy because they create new external-money obligations and cannot be inferred from negative amounts.

## Validation evidence

Completed from the workspace with migration `202607280011_phase7_disputes_operations` applied:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/creator_collab pnpm db:deploy
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/creator_collab pnpm prisma:validate
git diff --check
```

All commands passed. The local PostgreSQL service at `postgresql://postgres:postgres@localhost:5432/creator_collab` was the database-validation prerequisite.
