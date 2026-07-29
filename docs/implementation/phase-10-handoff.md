# Phase 10 handoff

## Completed scope

- User-owned versioned email/push preferences, including HTTPS push endpoint validation and
  preference API/UI contract.
- Durable email/push delivery jobs with provider adapter boundary, job-scoped provider
  idempotency, delivery status reads, and append-only delivery attempts.
- Bounded worker claiming and exponential failure recovery independent of the business outbox.
- Phase 10 migration, OpenAPI, policy/recovery tests, and delivery invariants documentation.

## Invariants for later phases

1. A notification attempt is historical evidence. Never update or delete it; schedule a new
   attempt by changing only the delivery job's operational state.
2. A completed Phase 8 outbox projection is not coupled to email/push provider availability.
   Do not reopen, retry, or mutate the original outbox because external notification delivery
   failed.
3. Preferences apply when the inbox projection schedules a delivery; they do not rewrite prior
   notification facts or existing destinations.
4. Provider ingress is optional in local development. Production rollout must configure and
   test the relevant provider endpoint and honor the stable `notification-delivery:<jobId>` key.

## Next verified work

Start Phase 11 — external publication verification extension — only after defining the allowed
platform/authorization boundary. Keep checks objective, append evidence, and do not use the
delivery system to decide publication aesthetics or business state.

## Known limitations and risks

- The provided adapters are provider-agnostic HTTP ingress adapters rather than vendor SDKs;
  production credentials, webhook signature verification, unsubscribe/legal copy, and device
  token lifecycle require a separately approved provider integration.
- A reclaimed 120-second lease can yield more than one provider request during an unusually slow
  send. The stable provider idempotency key and separate immutable attempts make this visible;
  provider integrations must enforce that idempotency key.

## Validation completed

- Local migration `202607290014_phase10_notification_delivery_preferences` deployed with
  `pnpm db:deploy`; all three tables and the append-only attempt trigger were queried directly.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` (35 tests), `pnpm build`,
  `pnpm prisma:validate`, and `git diff --check` passed.
