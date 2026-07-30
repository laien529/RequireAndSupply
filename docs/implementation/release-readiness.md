# V1 release-readiness runbook

## Migration and rollback boundary

Apply migrations only with `pnpm db:deploy` against the intended database. Migrations are
forward-only because domain, ledger, outbox, notification, and audit facts are append-only.
A release rollback reverts application code to its previous compatible image; it never removes
an applied migration or deletes data. Every migration must therefore be additive or preserve a
backward-compatible read path during the release window.

## Backup and restore rehearsal

Before production release, take a PostgreSQL point-in-time capable backup and restore it into a
non-production isolated database. Verify: all migration rows exist, escrow ledger totals match
balances, append-only triggers reject updates/deletes, and outbox/processed-event uniqueness is
preserved. Record the backup identifier, restore duration, and operator in the release ticket.

## Alert thresholds

- Alert immediately on an outbox event with `attempts >= 5` and a non-null `last_error`.
- Alert on an active outbox lease older than 120 seconds.
- Alert on any readiness failure, migration failure, or worker process restart loop.
- Use `GET /api/v1/admin/operations/outbox` only from a platform organization. Retry is the
  explicit audited endpoint, never a direct database update.

## Smoke path

Exercise one isolated demo campaign through funding, recruitment, creator acceptance, content
review, publication verification, result acceptance, settlement, and inbox projection. Then
verify the outbox monitor reports no unhandled failed delivery and the operation log contains
each critical action. Do not run a smoke path against production money or user data.
