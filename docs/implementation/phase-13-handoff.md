# Phase 13 handoff

## Completed scope

- Recorded and implemented the confirmed D13-1 through D13-6 boundary: two linear stages,
  `CONTENT_APPROVED` then `RESULT_ACCEPTED`, with full escrow before acceptance.
- Commercial previews optionally carry a frozen first-stage rate. Acceptance writes immutable
  stage plans and deterministic per-allocation integer splits; the second stage owns each
  Price Item's remainder, including MCN income.
- Added explicit stage listing, merchant acceptance, platform automatic acceptance, and
  per-beneficiary stage-line execution APIs. The worker applies the 72-hour rule and retries
  only failed recipient lines.
- Added stage settlement snapshots/attempts, append-only constraints, stage-aware dispute
  block/release records, and a stage-scoped arbitration refund limit.
- Preserved historical single-settlement Collaborations. The old result-accept action rejects
  a staged Collaboration rather than creating a second source of payment truth.

## Invariants for later phases

1. A staged Price Item's two allocation amounts must sum exactly to its frozen amount. Do not
   recompute from a live MCN relation or change the original allocation after acceptance.
2. Stage 2 may be objectively verified early, but cannot enter acceptance or release funds
   until stage 1 is fully settled. `triggered_at` remains the verification-time basis for its
   72-hour guard.
3. OPEN disputes block stages and unfinished stage lines. Release restores the recorded prior
   status; refund leaves them blocked. Completed external payouts are never clawed back.
4. A staged merchant refund must name `paymentStageId` and `sourcePriceItemId`; it cannot
   exceed both that stage's frozen source allocation and current un-released Task escrow.
5. Change Proposals for a staged Collaboration may only add a newly frozen allocation to the
   unaccepted final stage. Do not edit stage count, ratios, or historical stage facts.

## Validation

- Local migration `202607290017_phase13_staged_payments` deployed with `pnpm db:deploy`.
- `pnpm lint`, `pnpm typecheck`, `pnpm build`, Prisma validation, and `git diff --check`
  passed.
- `pnpm test` passed: 47 tests across shared, API, and worker packages. This sandbox lacks a
  `localhost` hosts mapping, so only the test invocation used a temporary DNS shim outside the
  repository; application and test source do not depend on that shim.

## Explicitly not implemented

- More than two stages, parallel/branching stages, staged top-ups, stage reallocation,
  recipient clawbacks, replacement recipients, automatic refunds, or multi-stage arbitration.
