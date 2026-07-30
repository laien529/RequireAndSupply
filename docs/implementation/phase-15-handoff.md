# Phase 15 handoff

## Completed scope

- Added the `NEGOTIATION_CLOSED` Collaboration terminal state and append-only
  `collaboration_selection_releases` facts through migration
  `202607290019_phase15_negotiation_release`.
- Added the zero-money `closeSelectedNegotiation()` guard. It requires a
  selected Collaboration/application and rejects any allocation, stage or
  settlement fact before releasing capacity.
- Wired creator decline, merchant counteroffer rejection, direct-MCN term
  rejection, platform manual selection expiry and a bounded Worker expiry sweep
  into that one state transition.
- Reopens the application to `APPLIED` and recomputes Task `RECRUITING`/`FULL`
  capacity atomically, while retaining all offer history. A subsequent attempt
  is an explicit new selection and a new Phase 14 bounded offer.
- Added the Phase 15 OpenAPI contract, policy tests and implementation/decision
  documents.

## Invariants for later phases

1. Do not reuse `NEGOTIATION_CLOSED` as a cancellation path for an accepted
   Collaboration. Its zero-money assertions are mandatory.
2. A selection release is unique and append-only. Never delete old offers or
   reset a Collaboration to `SELECTED`; select again to create new history.
3. Worker expiry must use database time plus a serializable lock; it must not
   accept a quote, recalculate commercial terms or touch escrow.
4. The existing Phase 7/13 dispute, refund and payout restrictions still apply
   unchanged to every `IN_PROGRESS` or later Collaboration.

## Validation

- `pnpm lint` — passed.
- `pnpm typecheck` — passed.
- Full workspace test suite — passed (51 tests: 2 shared, 43 API, 6 Worker).
- Prisma schema validation and local deployment of migration
  `202607290019_phase15_negotiation_release` — passed.

## Explicitly not implemented

- Reopening/renewing an offer inside its original Collaboration, free-form or
  repeated negotiation, automatic re-selection, or automatic offer creation.
- Closing accepted work, refunds, escrow release, clawbacks, recipient changes,
  reallocation or any dispute/settlement changes.
