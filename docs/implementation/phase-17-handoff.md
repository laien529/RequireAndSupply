# Phase 17 handoff

## Completed scope

- Added the role-filtered, read-only funds-finality view and the corresponding
  OpenAPI contract.
- Added policy guidance and coverage for the confirmed finality boundary.
- Added a compact web page explaining the same boundary.

## Invariants

1. This Phase does not introduce an accepted-collaboration cancellation path.
2. It cannot refund a Fund Allocation, replace a beneficiary, create a
   clawback, or change a settlement/dispute status.
3. It has no migration and emits no Domain Event, Outbox Event or Operation
   Log because it performs only reads.

## Explicitly not implemented

- mutual termination, allocation refunds, proportional refunds, recipient
  changes, clawbacks, netting, mixed/multi-stage arbitration and dispute
  overrides.

## Validation

- API lint and typecheck passed.
- API tests passed: 48 tests, including the two new finality-policy cases.
- Shared and Worker lint/typecheck/tests passed (2 and 6 tests respectively).
- Web lint/typecheck and production build passed; the Web package has no test
  files and exits successfully by configuration.
- Prisma validation and `git diff --check` passed.

The root recursive scripts invoke the host-default pnpm/Node from child
processes, which is outside the project's declared engine range. The same
quality gate was therefore run package-by-package with Node 20.19.5 and pnpm
10.13.1.
