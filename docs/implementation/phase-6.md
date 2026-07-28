# Phase 6 — publication, acceptance, and multi-beneficiary settlement

## Boundary and invariants

Phase 6 starts only after the Phase 4 `APPROVED_TO_PUBLISH` guard has closed all
critical issues. A creator submits a new immutable `Publication` row with a URL and
structured evidence; evidence is never overwritten. Platform verification appends a
`PublicationCheck` containing objective facts only. A failed check returns the
Collaboration to `APPROVED_TO_PUBLISH`, so the creator can submit new evidence without
rewriting the failed submission.

```text
APPROVED_TO_PUBLISH → PUBLISHED → AWAITING_ACCEPTANCE → SETTLING
                                               └──────→ SETTLED / PARTIALLY_SETTLED
```

The merchant may accept only a verified publication. The worker independently applies
the 72-hour UTC guard (`verified_at + 72 hours`) before auto-accepting; it uses a
serializable transaction and the unique `settlements.collaboration_id` constraint, so
competing merchant and worker actions cannot create two settlements.

## Frozen settlement source

Settlement creation locks the Collaboration, latest immutable Commercial Version,
and every existing `FundAllocation`. It creates one immutable Settlement snapshot and
groups allocations into one Settlement Line per beneficiary organization and currency.
Each line stores its source allocation/Price Item identities, types, visibility, amount,
currency, and beneficiary. It never reads a live MCN relation or current default fee.

`FundAllocation`, `PriceItem`, `CommercialVersion`, Settlement snapshot and line amount
are never mutated. Actual payout is represented only by append-only
`SettlementAttempt` rows. A successful line atomically creates an `EscrowLedgerEntry`
`RELEASE_DEBIT`; it cannot be paid again because its line status/version is locked.

## Execution and recovery

The Phase 6 worker scans only `PENDING` or `FAILED` lines with `FOR UPDATE SKIP LOCKED`.
It records a fresh idempotency key per line version and executes the simulated provider
for that one recipient. Successful recipients remain completed while a different
recipient fails. The Settlement derives `COMPLETED`, `PARTIALLY_SETTLED`, or `FAILED`
from its independent line states. Each worker action writes Domain Event and Transactional
Outbox rows in its same serializable transaction.

## API and visibility

- API contract: [`phase-6.yaml`](../openapi/phase-6.yaml)
- creator: submit publication evidence;
- platform: objective verification, guarded automatic acceptance, and line execution;
- brand: accept result;
- all participants: role-filtered settlement view;
- MCN: `/mcn/income` returns only its own frozen Settlement Lines.

The web route `/settlement` is a compact workflow/visibility surface. API permission
and organization-context checks remain authoritative.

## Refund and dispute boundary

Existing `PriceItem` reversal fields continue to be append-only. Phase 6 never changes
an original price/allocation during payment. Formal refund calculation, dispute opening,
and the resulting blocking of unfinished lines require the Phase 7 Dispute aggregate;
the Phase 6 automatic worker is structured so that Phase 7 adds that lock check before
auto-acceptance/line selection. No dispute table existed before this phase, so there is
no placeholder status or mutable shortcut here.
