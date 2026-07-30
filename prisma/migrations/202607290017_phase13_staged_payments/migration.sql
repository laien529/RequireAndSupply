CREATE TYPE "PaymentStageType" AS ENUM ('CONTENT_APPROVED', 'RESULT_ACCEPTED');
CREATE TYPE "PaymentStageStatus" AS ENUM ('PENDING', 'AWAITING_ACCEPTANCE', 'SETTLING', 'SETTLED', 'PARTIALLY_SETTLED', 'BLOCKED');

CREATE TABLE "payment_stages" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "collaboration_id" UUID NOT NULL REFERENCES "collaborations"("id") ON DELETE RESTRICT,
  "commercial_version_id" UUID NOT NULL REFERENCES "commercial_versions"("id") ON DELETE RESTRICT,
  "sequence" INTEGER NOT NULL CHECK ("sequence" IN (1, 2)),
  "type" "PaymentStageType" NOT NULL,
  "rate_basis_points" INTEGER NOT NULL CHECK ("rate_basis_points" BETWEEN 1 AND 9999),
  "status" "PaymentStageStatus" NOT NULL DEFAULT 'PENDING',
  "triggered_at" TIMESTAMPTZ(6),
  "accepted_at" TIMESTAMPTZ(6),
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" > 0),
  "snapshot" JSONB NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE("collaboration_id", "sequence"),
  UNIQUE("collaboration_id", "type")
);
CREATE INDEX "payment_stages_status_triggered_idx" ON "payment_stages"("status", "triggered_at");
CREATE TRIGGER payment_stages_no_snapshot_rewrite BEFORE UPDATE ON "payment_stages" FOR EACH ROW
WHEN (OLD.collaboration_id IS DISTINCT FROM NEW.collaboration_id
   OR OLD.commercial_version_id IS DISTINCT FROM NEW.commercial_version_id
   OR OLD.sequence IS DISTINCT FROM NEW.sequence
   OR OLD.type IS DISTINCT FROM NEW.type
   OR OLD.rate_basis_points IS DISTINCT FROM NEW.rate_basis_points
   OR OLD.snapshot IS DISTINCT FROM NEW.snapshot
   OR OLD.created_at IS DISTINCT FROM NEW.created_at)
EXECUTE FUNCTION prevent_append_only_change();

CREATE TABLE "payment_stage_allocations" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "payment_stage_id" UUID NOT NULL REFERENCES "payment_stages"("id") ON DELETE RESTRICT,
  "fund_allocation_id" UUID NOT NULL REFERENCES "fund_allocations"("id") ON DELETE RESTRICT,
  "amount_minor" BIGINT NOT NULL CHECK ("amount_minor" >= 0),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE("payment_stage_id", "fund_allocation_id")
);
CREATE TRIGGER payment_stage_allocations_append_only BEFORE UPDATE OR DELETE ON "payment_stage_allocations"
  FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();

CREATE TABLE "payment_stage_settlements" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "payment_stage_id" UUID NOT NULL UNIQUE REFERENCES "payment_stages"("id") ON DELETE RESTRICT,
  "status" "SettlementStatus" NOT NULL DEFAULT 'PENDING',
  "snapshot" JSONB NOT NULL,
  "accepted_at" TIMESTAMPTZ(6) NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" > 0),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "payment_stage_settlements_status_created_idx" ON "payment_stage_settlements"("status", "created_at");
CREATE TRIGGER payment_stage_settlements_no_snapshot_rewrite BEFORE UPDATE ON "payment_stage_settlements" FOR EACH ROW
WHEN (OLD.payment_stage_id IS DISTINCT FROM NEW.payment_stage_id
   OR OLD.snapshot IS DISTINCT FROM NEW.snapshot
   OR OLD.accepted_at IS DISTINCT FROM NEW.accepted_at
   OR OLD.created_at IS DISTINCT FROM NEW.created_at)
EXECUTE FUNCTION prevent_append_only_change();

CREATE TABLE "payment_stage_settlement_lines" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "payment_stage_settlement_id" UUID NOT NULL REFERENCES "payment_stage_settlements"("id") ON DELETE RESTRICT,
  "beneficiary_organization_id" UUID NOT NULL REFERENCES "organizations"("id") ON DELETE RESTRICT,
  "type" "SettlementLineType" NOT NULL,
  "amount_minor" BIGINT NOT NULL CHECK ("amount_minor" > 0),
  "currency" CHAR(3) NOT NULL,
  "status" "SettlementLineStatus" NOT NULL DEFAULT 'PENDING',
  "snapshot" JSONB NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" > 0),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE("payment_stage_settlement_id", "beneficiary_organization_id", "currency")
);
CREATE INDEX "payment_stage_settlement_lines_status_idx" ON "payment_stage_settlement_lines"("payment_stage_settlement_id", "status");
CREATE TRIGGER payment_stage_settlement_lines_no_snapshot_rewrite BEFORE UPDATE ON "payment_stage_settlement_lines" FOR EACH ROW
WHEN (OLD.payment_stage_settlement_id IS DISTINCT FROM NEW.payment_stage_settlement_id
   OR OLD.beneficiary_organization_id IS DISTINCT FROM NEW.beneficiary_organization_id
   OR OLD.type IS DISTINCT FROM NEW.type OR OLD.amount_minor IS DISTINCT FROM NEW.amount_minor
   OR OLD.currency IS DISTINCT FROM NEW.currency OR OLD.snapshot IS DISTINCT FROM NEW.snapshot
   OR OLD.created_at IS DISTINCT FROM NEW.created_at)
EXECUTE FUNCTION prevent_append_only_change();

CREATE TABLE "payment_stage_settlement_attempts" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "payment_stage_settlement_line_id" UUID NOT NULL REFERENCES "payment_stage_settlement_lines"("id") ON DELETE RESTRICT,
  "idempotency_key" TEXT NOT NULL UNIQUE,
  "status" "SettlementAttemptStatus" NOT NULL,
  "provider_reference" TEXT UNIQUE,
  "failure_code" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ((status = 'SUCCEEDED' AND provider_reference IS NOT NULL AND failure_code IS NULL)
      OR (status = 'FAILED' AND provider_reference IS NULL AND failure_code IS NOT NULL))
);
CREATE INDEX "payment_stage_settlement_attempts_line_created_idx" ON "payment_stage_settlement_attempts"("payment_stage_settlement_line_id", "created_at");
CREATE TRIGGER payment_stage_settlement_attempts_append_only BEFORE UPDATE OR DELETE ON "payment_stage_settlement_attempts"
  FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();

ALTER TABLE "financial_adjustments" ADD COLUMN "payment_stage_id" UUID REFERENCES "payment_stages"("id") ON DELETE RESTRICT;
CREATE INDEX "financial_adjustments_payment_stage_idx" ON "financial_adjustments"("payment_stage_id") WHERE "payment_stage_id" IS NOT NULL;

CREATE TABLE "dispute_payment_stage_blocks" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "dispute_id" UUID NOT NULL REFERENCES "disputes"("id") ON DELETE RESTRICT,
  "payment_stage_id" UUID NOT NULL UNIQUE REFERENCES "payment_stages"("id") ON DELETE RESTRICT,
  "blocked_from_status" "PaymentStageStatus" NOT NULL CHECK ("blocked_from_status" IN ('PENDING','AWAITING_ACCEPTANCE','SETTLING','PARTIALLY_SETTLED')),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "dispute_payment_stage_blocks_dispute_created_idx" ON "dispute_payment_stage_blocks"("dispute_id", "created_at");
CREATE TABLE "dispute_payment_stage_releases" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "dispute_payment_stage_block_id" UUID NOT NULL UNIQUE REFERENCES "dispute_payment_stage_blocks"("id") ON DELETE RESTRICT,
  "arbitration_decision_id" UUID NOT NULL REFERENCES "arbitration_decisions"("id") ON DELETE RESTRICT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "dispute_payment_stage_settlement_blocks" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "dispute_id" UUID NOT NULL REFERENCES "disputes"("id") ON DELETE RESTRICT,
  "payment_stage_settlement_line_id" UUID NOT NULL UNIQUE REFERENCES "payment_stage_settlement_lines"("id") ON DELETE RESTRICT,
  "blocked_from_status" "SettlementLineStatus" NOT NULL CHECK ("blocked_from_status" IN ('PENDING','FAILED')),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "dispute_payment_stage_settlement_blocks_dispute_created_idx" ON "dispute_payment_stage_settlement_blocks"("dispute_id", "created_at");
CREATE TABLE "dispute_payment_stage_settlement_releases" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "dispute_payment_stage_settlement_block_id" UUID NOT NULL UNIQUE REFERENCES "dispute_payment_stage_settlement_blocks"("id") ON DELETE RESTRICT,
  "arbitration_decision_id" UUID NOT NULL REFERENCES "arbitration_decisions"("id") ON DELETE RESTRICT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TRIGGER dispute_payment_stage_blocks_append_only BEFORE UPDATE OR DELETE ON "dispute_payment_stage_blocks" FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();
CREATE TRIGGER dispute_payment_stage_releases_append_only BEFORE UPDATE OR DELETE ON "dispute_payment_stage_releases" FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();
CREATE TRIGGER dispute_payment_stage_settlement_blocks_append_only BEFORE UPDATE OR DELETE ON "dispute_payment_stage_settlement_blocks" FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();
CREATE TRIGGER dispute_payment_stage_settlement_releases_append_only BEFORE UPDATE OR DELETE ON "dispute_payment_stage_settlement_releases" FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();
