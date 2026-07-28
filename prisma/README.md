# Prisma

Phase 0 establishes the PostgreSQL datasource and migration commands only. Domain models begin in Phase 1 after the commercial, MCN, participant-role, and append-only constraints have been reviewed.

Commands:

```bash
pnpm prisma:validate
pnpm db:migrate -- --name meaningful_migration_name
pnpm db:deploy
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/creator_collab pnpm db:seed
```

Do not use `prisma db push` for shared, staging, or production databases. Prisma migrations that need database-level checks must contain hand-written SQL for the relevant PostgreSQL constraints.

`202607280001_phase1_identity_organizations` installs the Phase 1 models and PostgreSQL constraints. The idempotent local seed creates a brand, MCN, two creator organizations, memberships/RBAC, one campaign participant example, and both a 20% commission and ¥500.00 fixed quote-input relation.
