# Phase 1 handoff

## Scope completed

- Identity persistence, organization/membership context, explicit RBAC, and named campaign/collaboration participant roles.
- MCN–creator relation draft/activate/suspend/terminate actions plus draft-only fee-rule revision.
- PostgreSQL migration with money/time/version constraints, active-effective-period overlap exclusion, append-only event/audit/idempotency safeguards, outbox persistence, and idempotent seed.
- API DTOs/controllers/guards and Phase 1 OpenAPI/documentation.

## Contract for Phase 2/3

- Do not add a client-writable status field or a generic action endpoint.
- Participant rows already use strong campaign/collaboration foreign keys; extend the existing aggregates rather than replacing those identifiers with polymorphic references.
- `CreatorManagementRelation.defaultFee*` is only a quote input. At `POST /collaborations/:id/accept`, Phase 3 must re-read the referenced relation in the same transaction using `findActiveEffectiveAt`, then freeze all commercial terms into a Commercial Version/Price Items/Fund Allocations.
- A `SUSPENDED`, `TERMINATED`, expired, or future-effective relation invalidates the preview and requires regeneration. Never read the current default rule when settling history.

## Verification to rerun

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/creator_collab pnpm prisma:validate
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/creator_collab pnpm db:deploy
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/creator_collab pnpm db:seed
```

## Known limitations / risks

- Phase 1's JWT verifier supports HS256 and verifies `sub`/expiry, but operational token issuance, issuer/audience policy, signing-key rotation, and external identity provisioning remain platform-integration work.
- Seed execution requires a PostgreSQL `psql` client. The supplied Docker PostgreSQL image has it; local developer machines without `psql` can use `docker compose exec -T postgres psql ... < prisma/seed.sql`.
- The local Phase 1 migration has been applied to the local development database. It is additive and has no production data migration path because no Phase 0 domain tables existed.
