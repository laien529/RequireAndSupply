# Phase task plan

Each task is independently verifiable. A task that changes a domain API includes its DTO/OpenAPI contract; a task that changes persistence includes its migration; every complex action includes normal, authorization, conflict, idempotency, and concurrency coverage where applicable.

## Codex task boundary

Each Phase is executed in its own Codex task and finishes with a separate phase handoff. This Phase 0 task must not become a long-running container for later phases. Dependent phases are started only after the predecessor has passed its quality gate. Independent work may run in parallel only when it changes disjoint files and imports only already-frozen contracts; it must be merged and audited in the owning Phase task.

## Automatic continuation

After a Phase passes its quality gate, Codex must commit it, update its handoff/current state,
and automatically begin the next approved Phase. It stops only for a product, financial, legal,
or compliance decision that is not already recorded in the roadmap. A completed V1 Phase is
never authority to introduce deferred architecture early.

## Phase 0 — engineering baseline

1. Workspace, Git, scripts, Node/pnpm policy, and local dependency configuration.
2. Shared contracts: money, API errors, trace context, domain-event envelope.
3. API baseline: validated configuration, trace middleware, exception filter, liveness/readiness endpoints.
4. Web and worker bootstraps; Prisma toolchain and migration convention.
5. CI, local-run documentation, quality checks, and phase handoff.

## Phase 1 — identity, organizations, permissions, MCN relation

1. Users, organizations, memberships, organization context, and RBAC schema/API.
2. Organization-scoped authentication and permission guards.
3. Campaign/collaboration participant-role model.
4. CreatorManagementRelation lifecycle: draft, activate, suspend, terminate; effective-period overlap protection.
5. MCN default-fee rule management, audit events, seed data, and tests.

## Phase 2 — campaigns, tasks, escrow funding

1. Quick Campaign and Task creation with requirement definitions.
2. Campaign/task permissions, participant roles, and marketplace publication state.
3. Funding order creation and simulated payment provider contract.
4. Idempotent payment callback, escrow balance accounting, audit/outbox events.
5. Campaign/task UI and funding tests.

## Phase 3 — applications, selection, preview, acceptance

1. Marketplace query, applications, invitations, and selection with explicit state actions.
2. Commercial preview calculation, versioning, hash, role-filtered visibility, and MCN fee modes.
3. Atomic creator acceptance: locks, capacity, expiry, snapshot, commercial version, price ledger, and multi-beneficiary allocations.
4. Idempotency, optimistic locking, funding sufficiency, MCN-relation validity, and concurrency tests.
5. Collaboration APIs, DTOs/OpenAPI, merchant/creator/MCN acceptance UI.

## Phase 4 — submissions and review

1. Upload authorization and immutable submission/version model.
2. Review round and append-only structured ReviewIssue/event lifecycle.
3. Creator issue-resolution submission and merchant verification/rejection actions.
4. Publication approval guards and review workflow UI.
5. Requirement linkage, authorization, immutability, and state-conflict tests.

## Phase 5 — commercial changes

1. Change-proposal creation, permissions, expiry, and creator decision.
2. Additional funding when required and atomic effective transition.
3. New commercial-version snapshot and append-only price items/reversals.
4. Commercial visibility and change-history UI.
5. Funding, ledger immutability, and concurrency tests.

## Phase 6 — publication, acceptance, multi-beneficiary settlement

1. Publication evidence submission and objective platform verification.
2. Merchant acceptance and guarded 72-hour automatic acceptance.
3. Immutable Settlement creation, settlement lines, and per-line attempts.
4. Idempotent worker execution/retry, partial settlement recovery, and MCN income query.
5. Refund/reversal policy handling, role-filtered settlement views, end-to-end money tests.

## Phase 7 — disputes and operations

1. Dispute/evidence model and state actions that block unfinished settlement lines.
2. Arbitration decisions, append-only financial adjustments, and release/block handling.
3. Operation logs, global transaction search, and operational case views.
4. Authorization, automatic-action blocking, and auditability tests.

## Phase 8 — asynchronous product capabilities

1. Idempotent outbox consumer framework and operational retry monitoring.
2. Notifications and user inbox projections.
3. Campaign progress projections and basic credit metrics.
4. Worker observability, failure recovery, and load-safe tests.

## Phase 9 — V1 release readiness and operational recovery

1. Platform-only, audited rescheduling of failed or stale outbox delivery.
2. Delivery lease/attempt operational contract, recovery integration coverage, and no-duplicate projection proof.
3. Release-readiness: migration/rollback boundary, backup/restore rehearsal, alert thresholds, and end-to-end smoke path.
4. No new commercial, settlement, dispute, or money policy.

## Phase 10 — notification delivery and preferences

1. Versioned user-owned notification preferences and an authenticated API/UI contract.
2. Email/push adapters, provider idempotency, durable delivery jobs, and append-only attempts.
3. Bounded retry/lease recovery isolated from the business outbox and its immutable payload.
4. Delivery observability, migration, OpenAPI, and failure/validation tests.
5. No changes to business facts, funds, disputes, settlement, or outbox delivery semantics.

## Phase 11 — public URL verification

1. Validate only creator-submitted public HTTPS URLs; no OAuth, private data, or platform scraping.
2. Append-only availability evidence and durable bounded retry jobs.
3. Preserve existing explicit platform verification as the only publication state transition.

## Phase 12 — search and basic matching

1. Rebuildable marketplace-task search projection consumed idempotently from the existing outbox.
2. Creator-only task search using explicit title, currency, minor-unit fee, and requirement-type filters.
3. Stable, explainable filter-intersection response with projection freshness and no credit-metric input.
4. Compact marketplace UI, OpenAPI, migration, and projection/search tests.
5. No automatic recommendations, selection, eligibility decisions, or changes to commercial, funds, disputes, settlement, or outbox invariants.
