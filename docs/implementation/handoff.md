# Phase 0 handoff

## Scope

Build the runnable engineering baseline only. Do not introduce domain models, generic status actions, or business workflow implementation in Phase 0.

## Required reading for the next task

1. `AGENTS.md`
2. `docs/implementation/current-state.md`
3. This document and `docs/implementation/decisions.md`
4. The prompt and domain documents relevant to the assigned Phase

## Critical constraints to retain

- All money is `BIGINT` minor units plus ISO 4217 currency.
- Critical actions use expected-version locking, idempotency keys, a PostgreSQL transaction, a domain event, and an outbox event.
- Append-only records are never updated or deleted.
- MCN commercial terms are frozen at acceptance; current default settings are never used for historical settlement.
- An MCN relation must still be active/effective at acceptance; otherwise its preview is invalid.

## Completion evidence expected from Phase 0

- Dependency installation, local startup, lint, typecheck, tests, build, and Prisma validation results.
- Exact commands and any environment-dependent prerequisites documented in `README.md`.

## Actual Phase 0 result

- Dependencies are locked in `pnpm-lock.yaml` and static quality checks passed.
- API liveness/trace behavior and dependency-unavailable readiness behavior were verified.
- `docker compose up -d` is pending only because the local Docker daemon was not running; see `phase-0.md` before retrying.
