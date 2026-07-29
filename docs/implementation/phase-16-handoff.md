# Phase 16 handoff

## Completed scope

- Added the confirmed D16-1 through D16-6 boundary for explicit Task closure
  and refund of only uncommitted escrow.
- Added source-linked `task_escrow_refunds` and append-only
  `task_escrow_refund_attempts`. A refund amount/source/currency/reference is
  immutable; only the explicit delivery lifecycle may move.
- Added the brand-only `closeTaskAndRequestRefunds()` action. It locks the Task
  and escrow, rejects all non-terminal Collaboration history and incomplete
  payment/settlement stages, closes the Task, then creates deterministic
  original-FundingOrder refund instructions without changing frozen commercial
  facts.
- Added a bounded worker that dispatches only pending/failed instructions and
  records append-only dispatch/timeout facts. The signed simulated provider
  callback is the sole path that can append `REFUND_DEBIT`, increment refunded
  escrow, complete an instruction and create the event/outbox/audit facts.
- Added API contract, schema/migration, policy coverage and documentation.

## Invariants for later phases

1. `close-and-refund` is not an accepted-collaboration cancellation path. Its
   terminal-history and no-outstanding-obligation checks are mandatory.
2. A completed Task refund never reuses a refund instruction, provider reference
   or provider event. Do not create a second `REFUND_DEBIT` for it.
3. Refund direction remains tied to the successful original Funding Order. Do
   not turn an unused Task balance into a wallet, recipient replacement or
   cross-Task netting mechanism.
4. Any OPEN dispute, incomplete stage or settlement, failed payout, or frozen
   allocation must use the existing dispute/arbitration process rather than
   this Task-close action.

## Validation

- `pnpm lint` — passed.
- `pnpm typecheck` — passed.
- `NODE_OPTIONS=--require=/private/tmp/phase14-dns-shim.cjs pnpm test` —
  passed: 54 tests (2 shared, 46 API, 6 Worker).
- `pnpm build` — passed.
- `DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/creator_collab pnpm prisma:validate` — passed.
- `git diff --check` — passed.
- `DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/creator_collab pnpm db:deploy` — passed; migration `202607290020_phase16_task_escrow_refunds` is applied locally.
- Runtime smoke — passed against a fresh demo Task: funding succeeded, the brand close action returned `CLOSED` with `10000` refundable minor units, and a signed successful refund callback returned `SUCCEEDED`.

## Environment note

In the restricted terminal sandbox, Prisma's Schema Engine cannot reach the
host-mapped PostgreSQL port and reports P1001/blank engine output. The same
commands succeed outside that network sandbox; the migration was applied and
verified with `prisma migrate status`. This is a local tooling-network boundary,
not a migration defect.

## Explicitly not implemented

- Accepted-work cancellation, refunds of frozen allocations, completed payout
  clawbacks, proportional auto-refunds, recipient replacement, cross-Task
  netting, or an override of the dispute/arbitration path.
