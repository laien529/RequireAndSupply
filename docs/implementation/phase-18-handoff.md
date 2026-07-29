# Phase 18 handoff

## Completed scope

- Added a platform-only, read-only dispute finality API and OpenAPI contract.
- Added policy guidance for blocked lines, refund residuals and the explicit
  prohibition on mixed arbitration automation, allocation refunds, recipient
  replacement and clawbacks.
- Added the cross-Phase deferred-scope register, which must be checked before
  later product/funds work begins.

## Invariants

1. The endpoint creates no dispute, arbitration decision, refund, allocation,
   settlement, Event, Outbox record or audit record.
2. A merchant-refund decision does not unlock blocked lines or derive a new
   entitlement for residual escrow.
3. The displayed escrow amount is diagnostic only; it cannot be used as a
   cancellation, allocation-refund or clawback instruction.

## Explicitly not implemented

- mixed arbitration, residual-fund disposition, automatic release,
  reallocation, allocation refunds, recipient replacement, clawbacks and
  dispute overrides.

## Validation

- API lint, typecheck, tests and build passed (50 API tests).
- Web lint, typecheck and production build passed.
- Prisma schema validation and `git diff --check` passed.
