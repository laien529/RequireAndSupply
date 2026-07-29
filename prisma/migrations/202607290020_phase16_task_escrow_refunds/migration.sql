CREATE TYPE "TaskEscrowRefundStatus" AS ENUM ('PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED');
CREATE TYPE "TaskEscrowRefundAttemptStatus" AS ENUM ('DISPATCHED', 'SUCCEEDED', 'FAILED', 'TIMED_OUT');

CREATE TABLE "task_escrow_refunds" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "task_id" UUID NOT NULL REFERENCES "tasks"("id") ON DELETE RESTRICT,
  "funding_order_id" UUID NOT NULL REFERENCES "funding_orders"("id") ON DELETE RESTRICT,
  "payer_organization_id" UUID NOT NULL REFERENCES "organizations"("id") ON DELETE RESTRICT,
  "amount_minor" BIGINT NOT NULL CHECK ("amount_minor" > 0),
  "currency" CHAR(3) NOT NULL,
  "provider" TEXT NOT NULL,
  "provider_refund_reference" TEXT NOT NULL UNIQUE,
  "status" "TaskEscrowRefundStatus" NOT NULL DEFAULT 'PENDING',
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" > 0),
  "created_by_user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "completed_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE("task_id", "funding_order_id")
);
CREATE INDEX task_escrow_refunds_task_status_created_idx ON "task_escrow_refunds"("task_id", "status", "created_at");
CREATE TRIGGER task_escrow_refunds_no_source_rewrite BEFORE UPDATE ON "task_escrow_refunds" FOR EACH ROW
WHEN (OLD.task_id IS DISTINCT FROM NEW.task_id
   OR OLD.funding_order_id IS DISTINCT FROM NEW.funding_order_id
   OR OLD.payer_organization_id IS DISTINCT FROM NEW.payer_organization_id
   OR OLD.amount_minor IS DISTINCT FROM NEW.amount_minor
   OR OLD.currency IS DISTINCT FROM NEW.currency
   OR OLD.provider IS DISTINCT FROM NEW.provider
   OR OLD.provider_refund_reference IS DISTINCT FROM NEW.provider_refund_reference
   OR OLD.created_by_user_id IS DISTINCT FROM NEW.created_by_user_id
   OR OLD.created_at IS DISTINCT FROM NEW.created_at)
EXECUTE FUNCTION prevent_append_only_change();

CREATE TABLE "task_escrow_refund_attempts" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "task_escrow_refund_id" UUID NOT NULL REFERENCES "task_escrow_refunds"("id") ON DELETE RESTRICT,
  "idempotency_key" TEXT NOT NULL UNIQUE,
  "provider_event_id" TEXT UNIQUE,
  "status" "TaskEscrowRefundAttemptStatus" NOT NULL,
  "provider_reference" TEXT,
  "failure_code" TEXT,
  "payload" JSONB NOT NULL,
  "occurred_at" TIMESTAMPTZ(6) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX task_escrow_refund_attempts_refund_created_idx ON "task_escrow_refund_attempts"("task_escrow_refund_id", "created_at");

ALTER TABLE "escrow_ledger_entries" ADD COLUMN "task_escrow_refund_id" UUID UNIQUE REFERENCES "task_escrow_refunds"("id") ON DELETE RESTRICT;

CREATE TRIGGER task_escrow_refund_attempts_append_only BEFORE UPDATE OR DELETE ON "task_escrow_refund_attempts"
  FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();
