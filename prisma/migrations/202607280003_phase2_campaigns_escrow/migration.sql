CREATE TYPE "CampaignMode" AS ENUM ('QUICK', 'STANDARD', 'ADVANCED');
CREATE TYPE "CampaignStatus" AS ENUM ('DRAFT', 'RECRUITING', 'PAUSED', 'CLOSED');
CREATE TYPE "TaskStatus" AS ENUM ('DRAFT', 'RECRUITING', 'FULL', 'CLOSED');
CREATE TYPE "RequirementType" AS ENUM ('TEXT', 'URL', 'ASSET', 'CHECKLIST');
CREATE TYPE "FundingOrderStatus" AS ENUM ('PENDING_PAYMENT', 'ESCROWED', 'EXPIRED', 'CANCELLED');
CREATE TYPE "PaymentAttemptStatus" AS ENUM ('SUCCEEDED', 'FAILED');
CREATE TYPE "EscrowLedgerEntryType" AS ENUM ('FUNDING_CREDIT', 'REFUND_DEBIT', 'RELEASE_DEBIT');

ALTER TABLE "campaigns"
  ADD COLUMN "mode" "CampaignMode" NOT NULL DEFAULT 'QUICK',
  ADD COLUMN "status" "CampaignStatus" NOT NULL DEFAULT 'DRAFT',
  ADD COLUMN "title" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE TABLE "tasks" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "campaign_id" UUID NOT NULL,
  "title" TEXT NOT NULL,
  "creator_fee_amount_minor" BIGINT NOT NULL,
  "currency" CHAR(3) NOT NULL,
  "capacity" INTEGER NOT NULL DEFAULT 1,
  "status" "TaskStatus" NOT NULL DEFAULT 'DRAFT',
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tasks_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tasks_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE RESTRICT,
  CONSTRAINT "tasks_creator_fee_positive" CHECK ("creator_fee_amount_minor" > 0),
  CONSTRAINT "tasks_capacity_positive" CHECK ("capacity" > 0),
  CONSTRAINT "tasks_currency_format" CHECK ("currency" ~ '^[A-Z]{3}$'),
  CONSTRAINT "tasks_version_positive" CHECK ("version" > 0)
);
CREATE INDEX "tasks_campaign_id_status_idx" ON "tasks"("campaign_id", "status");

CREATE TABLE "task_requirements" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "task_id" UUID NOT NULL,
  "type" "RequirementType" NOT NULL,
  "title" TEXT NOT NULL,
  "detail" TEXT NOT NULL,
  "required" BOOLEAN NOT NULL DEFAULT true,
  "sort_order" INTEGER NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "task_requirements_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "task_requirements_task_id_sort_order_key" UNIQUE ("task_id", "sort_order"),
  CONSTRAINT "task_requirements_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE RESTRICT,
  CONSTRAINT "task_requirements_sort_order_nonnegative" CHECK ("sort_order" >= 0)
);

CREATE TABLE "funding_orders" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "task_id" UUID NOT NULL,
  "payer_organization_id" UUID NOT NULL,
  "created_by_user_id" UUID NOT NULL,
  "amount_minor" BIGINT NOT NULL,
  "currency" CHAR(3) NOT NULL,
  "provider" TEXT NOT NULL,
  "provider_order_reference" TEXT NOT NULL,
  "status" "FundingOrderStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
  "version" INTEGER NOT NULL DEFAULT 1,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "funding_orders_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "funding_orders_provider_order_reference_key" UNIQUE ("provider_order_reference"),
  CONSTRAINT "funding_orders_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE RESTRICT,
  CONSTRAINT "funding_orders_payer_organization_id_fkey" FOREIGN KEY ("payer_organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT,
  CONSTRAINT "funding_orders_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
  CONSTRAINT "funding_orders_amount_positive" CHECK ("amount_minor" > 0),
  CONSTRAINT "funding_orders_currency_format" CHECK ("currency" ~ '^[A-Z]{3}$'),
  CONSTRAINT "funding_orders_version_positive" CHECK ("version" > 0)
);
CREATE INDEX "funding_orders_task_id_status_idx" ON "funding_orders"("task_id", "status");

CREATE TABLE "payment_attempts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "funding_order_id" UUID NOT NULL,
  "provider_event_id" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "status" "PaymentAttemptStatus" NOT NULL,
  "payload" JSONB NOT NULL,
  "occurred_at" TIMESTAMPTZ(6) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payment_attempts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payment_attempts_provider_event_id_key" UNIQUE ("provider_event_id"),
  CONSTRAINT "payment_attempts_funding_order_id_fkey" FOREIGN KEY ("funding_order_id") REFERENCES "funding_orders"("id") ON DELETE RESTRICT
);
CREATE INDEX "payment_attempts_funding_order_id_created_at_idx" ON "payment_attempts"("funding_order_id", "created_at");

CREATE TABLE "escrow_balances" (
  "task_id" UUID NOT NULL,
  "funded_amount_minor" BIGINT NOT NULL DEFAULT 0,
  "released_amount_minor" BIGINT NOT NULL DEFAULT 0,
  "refunded_amount_minor" BIGINT NOT NULL DEFAULT 0,
  "currency" CHAR(3) NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "escrow_balances_pkey" PRIMARY KEY ("task_id"),
  CONSTRAINT "escrow_balances_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE RESTRICT,
  CONSTRAINT "escrow_balances_nonnegative" CHECK ("funded_amount_minor" >= 0 AND "released_amount_minor" >= 0 AND "refunded_amount_minor" >= 0),
  CONSTRAINT "escrow_balances_covered" CHECK ("released_amount_minor" + "refunded_amount_minor" <= "funded_amount_minor"),
  CONSTRAINT "escrow_balances_currency_format" CHECK ("currency" ~ '^[A-Z]{3}$'),
  CONSTRAINT "escrow_balances_version_positive" CHECK ("version" > 0)
);

CREATE TABLE "escrow_ledger_entries" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "task_id" UUID NOT NULL,
  "funding_order_id" UUID,
  "type" "EscrowLedgerEntryType" NOT NULL,
  "amount_minor" BIGINT NOT NULL,
  "currency" CHAR(3) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "escrow_ledger_entries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "escrow_ledger_entries_funding_order_id_key" UNIQUE ("funding_order_id"),
  CONSTRAINT "escrow_ledger_entries_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE RESTRICT,
  CONSTRAINT "escrow_ledger_entries_funding_order_id_fkey" FOREIGN KEY ("funding_order_id") REFERENCES "funding_orders"("id") ON DELETE RESTRICT,
  CONSTRAINT "escrow_ledger_entries_amount_positive" CHECK ("amount_minor" > 0),
  CONSTRAINT "escrow_ledger_entries_currency_format" CHECK ("currency" ~ '^[A-Z]{3}$')
);
CREATE INDEX "escrow_ledger_entries_task_id_created_at_idx" ON "escrow_ledger_entries"("task_id", "created_at");

CREATE TRIGGER payment_attempts_append_only BEFORE UPDATE OR DELETE ON "payment_attempts"
  FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();
CREATE TRIGGER escrow_ledger_entries_append_only BEFORE UPDATE OR DELETE ON "escrow_ledger_entries"
  FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();
