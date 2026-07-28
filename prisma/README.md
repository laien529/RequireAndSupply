# Prisma

Phase 0 establishes the PostgreSQL datasource and migration commands only. Domain models begin in Phase 1 after the commercial, MCN, participant-role, and append-only constraints have been reviewed.

Commands:

```bash
pnpm prisma:validate
pnpm db:migrate -- --name meaningful_migration_name
pnpm db:deploy
```

Do not use `prisma db push` for shared, staging, or production databases. Prisma migrations that need database-level checks must contain hand-written SQL for the relevant PostgreSQL constraints.
