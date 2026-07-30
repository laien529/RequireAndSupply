# Phase 6 handoff

## Completed scope

- immutable publication evidence and append-only objective platform checks;
- verified-result merchant acceptance and a worker-operated 72-hour UTC auto-accept guard;
- immutable Settlement snapshots from frozen Commercial Versions and all Fund Allocations;
- beneficiary/currency Settlement Lines, append-only per-line Settlement Attempts, escrow
  release ledger entries, idempotent retry, and partial-settlement recovery;
- MCN income query, role-filtered settlement reads, API contract, compact UI, migration,
  worker, and policy tests.

## Important invariants for Phase 7+

1. Never recompute a settlement from current Task data or MCN defaults. Read the
   Settlement snapshot and its source allocation/Price Item identifiers.
2. A completed Settlement Line has already generated a `RELEASE_DEBIT`; no adjustment,
   dispute, or retry may pay it again. Corrections append financial records and explicit
   reversal Price Items rather than edit a line or allocation.
3. A failed recipient is independent: retry only that `FAILED` line. Do not roll back or
   repeat any `COMPLETED` line.
4. Publication evidence and Publication Checks are historical proof. Do not overwrite a
   failed publication; submit a new Publication after the Collaboration returns to
   `APPROVED_TO_PUBLISH`.
5. Phase 7 must add a dispute guard to both worker selectors before automatic acceptance
   and payout selection, and set unfinished lines to `BLOCKED` in its own explicit action.

## Validation performed

- baseline Phase 5 quality gate passed after safe worktree synchronization;
- Prisma migration `202607280010_phase6_publication_settlement` deployed successfully;
- Prisma schema validation passed;
- Phase 6 policy tests cover the exact 72-hour boundary and partial settlement derivation;
- full workspace lint, typecheck, tests, build, and diff check are re-run before handoff.

## Known limitation

The formal Dispute aggregate, arbitration refund calculation, and line blocking remain
deliberately in Phase 7. Phase 6 does not create a premature generic hold/status table.
