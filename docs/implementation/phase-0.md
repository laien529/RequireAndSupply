# Phase 0 — Engineering baseline

## Delivered

- Git repository, pinned Node/pnpm policy, pnpm lockfile, workspace scripts, formatting, lint, typecheck, test, and build baseline.
- `apps/web`: Next.js App Router, Tailwind setup, standalone output, and Phase 0 landing page.
- `apps/api`: NestJS configuration validation, trace middleware, stable API error shape, liveness/readiness endpoints, and PostgreSQL/Redis readiness probes.
- `apps/worker`: Nest standalone BullMQ worker shell for the future outbox queue.
- `packages/shared`: BigInt money primitives, stable domain errors, event envelopes, log context, and runtime configuration schema.
- `prisma/schema.prisma`: PostgreSQL datasource and migration commands only; no premature domain tables.
- CI workflow and local-start documentation.
- Phase-specific task plan and decision/handoff documentation.

## MCN decision retained

An MCN relation referenced by a commercial preview must be active and inside its effective period when the creator accepts. Otherwise the preview is invalid and the system must require a new preview.

## Verification

- All root lint, typecheck, unit tests, and production builds passed.
- Prisma schema validation passed with the documented local development `DATABASE_URL`.
- API production artifact and development command both served `GET /health/live` with the caller-supplied trace ID.
- With PostgreSQL and Redis unavailable, `GET /health/ready` returned `503` and `DEPENDENCY_NOT_READY` as designed.

## Local dependency verification

PostgreSQL, Redis, and MinIO were started through Docker Compose. API readiness was verified as `200 OK` against the local PostgreSQL and Redis services.

## Follow-up correction

The initial API/Worker launcher did not load the root `.env` file. Runtime configuration now finds `.env` from the pnpm initial directory, the current app directory, or the workspace root relative to the shared package before validation. This makes `pnpm dev` consume the documented `cp .env.example .env` setup.

## Next-task boundary

Do not continue Phase 1 in this task. Create a dedicated Phase 1 task and provide it `AGENTS.md`, `docs/implementation/current-state.md`, `docs/implementation/handoff.md`, `docs/implementation/decisions.md`, and the Phase 1 documents named in the roadmap.
