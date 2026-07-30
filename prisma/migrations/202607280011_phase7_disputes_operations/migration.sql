ALTER TYPE "CollaborationStatus" ADD VALUE IF NOT EXISTS 'DISPUTED';

CREATE TYPE "DisputeStatus" AS ENUM ('OPEN','RESOLVED_RELEASED','RESOLVED_REFUNDED','WITHDRAWN');
CREATE TYPE "DisputeDecisionType" AS ENUM ('RELEASE_SETTLEMENT','MERCHANT_REFUND');
CREATE TYPE "DisputeEvidenceType" AS ENUM ('STATEMENT','DOCUMENT','PLATFORM_RECORD','PAYMENT_RECORD','OTHER');
CREATE TYPE "FinancialAdjustmentType" AS ENUM ('MERCHANT_REFUND');

CREATE TABLE disputes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  collaboration_id UUID NOT NULL REFERENCES collaborations(id) ON DELETE RESTRICT,
  opened_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  opened_by_organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  reason_code TEXT NOT NULL,
  statement JSONB NOT NULL,
  collaboration_status_before_open "CollaborationStatus" NOT NULL,
  status "DisputeStatus" NOT NULL DEFAULT 'OPEN',
  version INT NOT NULL DEFAULT 1 CHECK (version > 0),
  resolved_at TIMESTAMPTZ(6),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX disputes_collaboration_status_created_idx ON disputes(collaboration_id, status, created_at);
CREATE UNIQUE INDEX disputes_one_open_per_collaboration_idx ON disputes(collaboration_id) WHERE status = 'OPEN';

CREATE TABLE dispute_evidences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dispute_id UUID NOT NULL REFERENCES disputes(id) ON DELETE RESTRICT,
  submitted_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  submitted_by_organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  type "DisputeEvidenceType" NOT NULL,
  content JSONB NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX dispute_evidences_dispute_created_idx ON dispute_evidences(dispute_id, created_at);

CREATE TABLE arbitration_decisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dispute_id UUID NOT NULL UNIQUE REFERENCES disputes(id) ON DELETE RESTRICT,
  decided_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  type "DisputeDecisionType" NOT NULL,
  rationale TEXT NOT NULL,
  facts JSONB NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE dispute_settlement_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dispute_id UUID NOT NULL REFERENCES disputes(id) ON DELETE RESTRICT,
  settlement_line_id UUID NOT NULL UNIQUE REFERENCES settlement_lines(id) ON DELETE RESTRICT,
  blocked_from_status "SettlementLineStatus" NOT NULL CHECK (blocked_from_status IN ('PENDING', 'FAILED')),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX dispute_settlement_blocks_dispute_created_idx ON dispute_settlement_blocks(dispute_id, created_at);

CREATE TABLE dispute_settlement_releases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dispute_settlement_block_id UUID NOT NULL UNIQUE REFERENCES dispute_settlement_blocks(id) ON DELETE RESTRICT,
  arbitration_decision_id UUID NOT NULL REFERENCES arbitration_decisions(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE financial_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dispute_id UUID NOT NULL REFERENCES disputes(id) ON DELETE RESTRICT,
  arbitration_decision_id UUID NOT NULL REFERENCES arbitration_decisions(id) ON DELETE RESTRICT,
  type "FinancialAdjustmentType" NOT NULL,
  source_price_item_id UUID NOT NULL REFERENCES price_items(id) ON DELETE RESTRICT,
  reversal_price_item_id UUID NOT NULL UNIQUE REFERENCES price_items(id) ON DELETE RESTRICT,
  payer_organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  beneficiary_organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  currency CHAR(3) NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX financial_adjustments_dispute_created_idx ON financial_adjustments(dispute_id, created_at);
CREATE INDEX financial_adjustments_source_price_item_idx ON financial_adjustments(source_price_item_id);

ALTER TABLE escrow_ledger_entries ADD COLUMN financial_adjustment_id UUID UNIQUE REFERENCES financial_adjustments(id) ON DELETE RESTRICT;

CREATE TRIGGER disputes_no_history_rewrite BEFORE UPDATE ON disputes FOR EACH ROW
WHEN (OLD.collaboration_id IS DISTINCT FROM NEW.collaboration_id
   OR OLD.opened_by_user_id IS DISTINCT FROM NEW.opened_by_user_id
   OR OLD.opened_by_organization_id IS DISTINCT FROM NEW.opened_by_organization_id
   OR OLD.reason_code IS DISTINCT FROM NEW.reason_code
   OR OLD.statement IS DISTINCT FROM NEW.statement
   OR OLD.collaboration_status_before_open IS DISTINCT FROM NEW.collaboration_status_before_open
   OR OLD.created_at IS DISTINCT FROM NEW.created_at)
EXECUTE FUNCTION prevent_append_only_change();
CREATE TRIGGER dispute_evidences_append_only BEFORE UPDATE OR DELETE ON dispute_evidences FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();
CREATE TRIGGER arbitration_decisions_append_only BEFORE UPDATE OR DELETE ON arbitration_decisions FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();
CREATE TRIGGER dispute_settlement_blocks_append_only BEFORE UPDATE OR DELETE ON dispute_settlement_blocks FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();
CREATE TRIGGER dispute_settlement_releases_append_only BEFORE UPDATE OR DELETE ON dispute_settlement_releases FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();
CREATE TRIGGER financial_adjustments_append_only BEFORE UPDATE OR DELETE ON financial_adjustments FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();
