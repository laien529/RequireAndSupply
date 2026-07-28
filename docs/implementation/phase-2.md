# Phase 2 — campaigns, tasks, and escrow funding

## Delivered boundary

Phase 2 introduces `QUICK` Campaign creation, a first Task with ordered structured requirements, and escrow funding through a simulated provider. A Brand creates the campaign/task in `DRAFT`; a task can enter `RECRUITING` only after a successful payment callback credits escrow. This phase does not implement marketplace discovery, applications, invitations, selection, commercial previews, collaboration acceptance, releases, refunds, or settlement.

## Explicit state actions

```text
Campaign: DRAFT --open task recruitment--> RECRUITING
Task:     DRAFT --openRecruitment--> RECRUITING
Order:    PENDING_PAYMENT --signed SUCCEEDED callback--> ESCROWED
```

There is no client-writable status field or generic workflow action. The callback may report `FAILED`, which is recorded append-only while the order remains `PENDING_PAYMENT`. A duplicate provider event returns the already-recorded outcome and never credits escrow twice.

## Funding and integrity guarantees

- Money is `BIGINT` in storage and is represented at the HTTP boundary as a positive decimal minor-unit string plus uppercase ISO currency.
- Creation and recruitment opening require an active organization context, `campaign:participant:manage`, `Idempotency-Key`, and a PostgreSQL transaction. Existing-task actions also require `expectedVersion`.
- The callback requires an HMAC-SHA256 signature. It writes one immutable `payment_attempt`, changes a successful order to `ESCROWED`, updates the task escrow balance, appends one `FUNDING_CREDIT` ledger entry, and writes Domain Event, Outbox Event, Operation Log, and idempotency record in one transaction.
- Database uniqueness on `provider_event_id` and `funding_order_id` ledger entries is the final duplicate-credit protection. Append-only triggers protect payment attempts and escrow ledger entries.
- Opening recruitment locks the task and escrow balance. It rejects an unfunded task with `ESCROW_FUNDING_REQUIRED`; it also checks owner context, version, and `DRAFT` state before changing the task and campaign.

## Data model

The Phase 2 migration adds task requirements, funding orders, payment attempts, a per-task escrow balance, and append-only escrow ledger entries. Their time columns are `TIMESTAMPTZ`; money columns are `BIGINT`; positive amount, uppercase-currency, capacity, version, and balance-coverage checks are in PostgreSQL.

The only provider in this phase is `SIMULATED`; its order reference expires after 30 minutes. Expiry/cancellation transitions, refunds, releases, allocation, and payout handling are deliberately deferred rather than being implied by a signed callback.

## API supplement and seed

The exact Phase 2 HTTP contract is [phase-2.yaml](../openapi/phase-2.yaml). The funding-order path is `/campaigns/{taskId}/funding-orders` for compatibility with the implemented route; its path parameter is explicitly a Task UUID.

`prisma/seed.sql` is idempotent and includes a Phase 2 quick campaign/task for local development. Apply migrations before seeding.

## Deferred to Phase 3

Phase 3 owns marketplace query and application/invitation/selection actions, capacity reservation, commercial preview/version/hash, MCN quote evaluation, active-effective MCN relation revalidation, immutable price/fund-allocation snapshots, and atomic collaboration acceptance. It must consume only escrowed funds and must never read current MCN default rules as historical settlement data.
