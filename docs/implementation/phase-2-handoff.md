# Phase 2 handoff

## Scope completed

- QUICK Campaign and Task creation with ordered structured requirements and explicit Brand ownership.
- Explicit `openRecruitment` transition guarded by owner context, optimistic version, and a positive escrow balance.
- Funding-order creation, signed simulated-provider callbacks, immutable payment attempts, escrow balance accounting, and immutable escrow ledger credits.
- Domain Event, Transactional Outbox, append-only Operation Log, and idempotency records for critical actions.
- Phase 2 migration, idempotent seed, OpenAPI supplement, documentation, and funding-provider unit coverage.

## Contract for Phase 3

- Treat `ESCROWED` funding/escrow balance as a prerequisite, not as a settlement or allocation. Phase 3 must atomically reserve/check sufficient funds for acceptance; it must not spend a balance by inference from funding orders.
- Keep all monetary values in minor-unit `BIGINT` fields and preserve the task currency. Releases/refunds require new explicit ledger actions and append-only entries, never edits to `FUNDING_CREDIT`.
- Keep `Task` and `Campaign` transitions explicit. Do not add a generic `updateStatus` endpoint or client-writable state fields.
- During acceptance, re-read any referenced MCN relation inside the acceptance transaction. It must be `ACTIVE` and effective; then freeze commercial terms, allocations, and price items instead of consulting a current default fee rule later.
- The implemented funding-order URL has the legacy route shape `/campaigns/{taskId}/funding-orders`; the parameter is a Task UUID. Preserve or deliberately migrate this public contract before renaming it.

## Verification completed

The Phase 2 full workspace quality gate completed successfully: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/creator_collab pnpm prisma:validate`, and `git diff --check`.

The local PostgreSQL migration and seed also completed: `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/creator_collab pnpm db:deploy` and `docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U postgres -d creator_collab < prisma/seed.sql`.

Runtime verification completed the sequence: create a funding order for the seeded task, submit a correctly HMAC-signed `SUCCEEDED` callback, then open recruitment. The task reached `RECRUITING` only after escrow was credited.

## Known limitations / risks

- The provider is intentionally simulated; operational provider onboarding, reconciliation, expiry processing, refunds, releases, and payout/settlement are deferred.
- A `FAILED` simulated callback records an immutable payment attempt but leaves the order pending; retry/expiry policy has not yet been implemented.
- There is no read API for task requirements, funding orders, or escrow balances yet; Phase 3 marketplace/detail work should add role-filtered query DTOs rather than exposing Prisma rows.
