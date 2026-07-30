# Current implementation state

## Completed

- Project materials and V1 business constraints have been reviewed.
- Phase 0 engineering baseline is implemented: pnpm workspace, web, API, worker, shared contracts, Prisma toolchain, CI, local dependency compose file, and handoff documents.
- API liveness, trace propagation, root `.env` loading, and readiness against the local PostgreSQL/Redis services were runtime-verified.
- Phase 1 is implemented: organization-scoped JWT authentication, users/organizations/memberships/RBAC, explicit campaign/collaboration participant roles, and MCN creator-management relation lifecycle/default fee quote inputs.
- Phase 2 is implemented: QUICK Campaign/Task creation with structured requirements, explicit escrow funding orders, signed simulated callbacks, append-only payment/escrow records, and the funded-only `openRecruitment` action.
- Phase 3 is implemented: marketplace applications/invitations/selection, immutable commercial previews, MCN quote evaluation and revalidation, requirement snapshots, and atomic multi-beneficiary collaboration acceptance.
- Phase 4 is implemented: S3-compatible upload authorization/integrity checks, immutable submission versions, structured review rounds/issues/events, and publication approval guard.
- Phase 5 is implemented: classified-new-requirement-only Change Proposals, creator decisions/expiry, escrow-gated atomic commercial changes, appended commercial versions/price items/allocations, and role-filtered commercial history.
- Phase 6 is implemented: immutable publication evidence, objective platform checks, merchant and guarded 72-hour automatic acceptance, frozen multi-beneficiary settlements, independent payout attempts/retries, partial recovery, and MCN income reads.
- Phase 7 is implemented: formal disputes/evidence, immutable arbitration decisions and merchant-refund adjustments, unfinished-line blocking/release, dispute guards for acceptance/payout workers, and platform operational case/transaction/audit reads.
- Phase 8 is implemented: idempotent outbox projections, user inbox notifications, campaign progress, basic credit metrics, retry monitoring, and bounded worker recovery safeguards.
- Phase 9 is implemented: platform-audited rescheduling for failed/stale outbox delivery and V1 release-readiness runbooks.
- Phase 10 is implemented: user-owned notification preferences plus durable, independently retryable email/push delivery attempts.
- Phase 11 is implemented: public HTTPS URL-only availability evidence with retryable workers and no OAuth/private-data access.
- Phase 12 is implemented: projection-only, explainable marketplace task search and explicit-filter matching with no credit-metric input or automatic decisions.
- Phase 13 is implemented: approved two-stage, linear, fully escrowed payment plans; immutable per-stage allocations, acceptance, recipient-isolated settlement attempts, dispute blocks, and stage-scoped unspent-escrow refunds.
- Phase 14 is implemented: one bounded structured commercial offer/counteroffer, explicit direct-MCN confirmation, at most one commission plus one fixed service fee, and atomic final ledger/stage-allocation freezing only at creator acceptance.
- Phase 15 is implemented: automatic/manual closure of never-accepted negotiations, append-only selection-release audit facts, and safe application/capacity recovery with no escrow movement.
- Phase 16 is implemented: brand-only Task closure after all obligations are terminal, immutable original-funding-source refund instructions, bounded asynchronous dispatch, and signed callback-only `REFUND_DEBIT` posting.
- Phase 17 is implemented: role-filtered, read-only funds-finality and dispute guidance for accepted collaborations; it creates no financial or workflow facts.
- Phase 18 is implemented: platform-only, read-only dispute-finality summaries and manual-operation guidance; it creates no arbitration or financial fact.

## Current phase


Phase 18 — implemented; validation status is recorded in the Phase 18 handoff.

## Next verified work

1. Record a separate product/funds decision before any accepted-collaboration cancellation, allocation refund, recipient replacement, clawback, mixed arbitration, or dispute override.

## Non-negotiable commercial rule

At collaboration acceptance, an MCN relation referenced by the commercial preview must still be `ACTIVE` and inside its effective period. A suspended, terminated, or expired relation invalidates the preview; a new preview is required.

## Validation completed

- `pnpm lint`
- `pnpm typecheck`
- `pnpm test`
- `pnpm build`
- `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/creator_collab pnpm prisma:validate`
- `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/creator_collab pnpm db:deploy` (Phase 1 through Phase 4 migrations applied)
- `docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U postgres -d creator_collab < prisma/seed.sql`
- API runtime: authenticated MCN context resolution and authorized DRAFT relation creation.
- API runtime: funding-order creation, correctly signed successful simulated callback, escrow credit, then funded-only recruitment opening.
- API runtime: creator application, brand selection, MCN commission preview, and creator acceptance with immutable requirement/price/allocation snapshots.
- API runtime: MinIO signed upload, immutable submission, structured critical issue, resolution verification, and guarded publication approval.
- Phase 7 migration `202607280011_phase7_disputes_operations` deployed locally; schema validation passed.
- Phase 7 full workspace lint, typecheck, tests (28 total), build, and diff check passed.
- Phase 8 migration `202607280012_phase8_async_projections` and Phase 9 migration `202607290013_phase9_outbox_operational_recovery` deployed locally; full lint, typecheck, tests, build, Prisma validation, and diff check passed.
- Phase 10 adds migration `202607290014_phase10_notification_delivery_preferences`; its local deployment and full quality-gate result are recorded in the Phase 10 handoff.
- Phase 11 migration `202607290015_phase11_public_url_verification` is deployed locally; its validation is recorded in the Phase 11 handoff.
- Phase 12 migration `202607290016_phase12_search_projections` is deployed locally; its validation is recorded in the Phase 12 handoff.
- Phase 13 migration `202607290017_phase13_staged_payments` is deployed locally. Full lint, typecheck, test (47 tests), build, Prisma validation, and diff checks passed. The sandbox lacks a `localhost` hosts mapping, so the test command was run with a temporary DNS-only shim outside the repository.
- Phase 14 migration `202607290018_phase14_offers_multi_mcn` is deployed locally. Full lint, typecheck, test (49 tests), build, Prisma validation, and diff checks passed; see `docs/implementation/phase-14-handoff.md`.
- Phase 15 migration `202607290019_phase15_negotiation_release` is deployed locally. Its detailed validation is recorded in `docs/implementation/phase-15-handoff.md`.
- Phase 16 migration `202607290020_phase16_task_escrow_refunds` is deployed locally. Full workspace lint, typecheck, build, 54 tests, Prisma validation and diff checks passed. An authenticated runtime smoke created a fresh zero-obligation Task, funded it, closed it, and accepted the signed successful refund callback.

## Web 登录演示（本地验收）

- 已提供商家、达人、服务商 / MCN 三个独立登录入口及对应工作台首页。
- 测试身份和密码见 `apps/web/README.md`；三者均为各自端的 Demo 最高权限身份。
- 登录使用服务端签名、HTTP-only Cookie，且路由会核对登录端身份；会话为 8 小时。
- 三端均已补充覆盖各导航模块的本地 Mock 数据，支持搜索和明确标记的页面内演示操作；刷新后恢复初始数据。
- 这不是 Phase 1 的真实认证、组织上下文和 RBAC 实现：账号未写入 PostgreSQL，也不提供真实业务 API 授权。后续 Phase 1 必须替换 Demo 账号表和会话逻辑，并保留业务动作的服务端权限校验。

## Known limitations and risks

- There is no domain schema or business implementation yet; this is intentional until Phase 1 onward.
- Web 登录仅为本地 Demo，固定账号和开发回退签名密钥不可部署到生产或共享环境。
- Local Docker dependencies are running. `GET /health/ready` returned 200 against PostgreSQL and Redis.
- 跨 Phase 的未实现能力、决策门与前置条件统一登记在
  [`deferred-scope-register.md`](./deferred-scope-register.md)。后续 Phase 必须先检查并更新该登记册。

- JWT issuance/identity-provider integration is intentionally deferred; Phase 1 verifies HS256 tokens for already-provisioned active users.
- Recipient clawbacks after a completed payout, partial reallocation to another beneficiary, and multi-stage arbitration remain intentionally deferred; see `docs/implementation/phase-7-handoff.md`.
- Marketplace search is eventually consistent with the outbox projection; it intentionally has no creator-profile inference, recommendation, or credit-driven decisioning.
- Phase 13 deliberately excludes additional stages, staged top-ups, stage reallocation, recipient clawbacks, and multi-stage arbitration; see `docs/implementation/phase-13.md`.
- Phase 14 deliberately excludes any third/directly nested MCN, a second commission, free-form or repeated negotiation, tiered pricing, proportional automatic refunds and clawbacks; see `docs/implementation/phase-14.md`.
- Phase 15 deliberately excludes reopening an old negotiation, automatic re-selection, and any accepted-collaboration cancellation or money movement; see `docs/implementation/phase-15.md`.
- Phase 16 deliberately excludes accepted-collaboration cancellation, allocation refunds, completed-payout clawbacks, recipient replacement and dispute overrides; see `docs/implementation/phase-16.md`.
