CREATE TYPE "CommercialOfferStatus" AS ENUM (
  'MERCHANT_PROPOSED', 'CREATOR_COUNTERED', 'MERCHANT_ACCEPTED', 'REJECTED', 'EXPIRED', 'ACCEPTED'
);
CREATE TYPE "CommercialOfferMcnTermStatus" AS ENUM ('PENDING', 'CONFIRMED', 'REJECTED');

CREATE TABLE "commercial_offers" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "collaboration_id" UUID NOT NULL REFERENCES "collaborations"("id") ON DELETE RESTRICT,
  "parent_offer_id" UUID UNIQUE REFERENCES "commercial_offers"("id") ON DELETE RESTRICT,
  "sequence" INTEGER NOT NULL CHECK ("sequence" IN (1, 2)),
  "status" "CommercialOfferStatus" NOT NULL,
  "commercial_hash" TEXT NOT NULL UNIQUE,
  "requirement_hash" TEXT NOT NULL,
  "snapshot" JSONB NOT NULL,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" > 0),
  "created_by_user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "decided_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE("collaboration_id", "sequence")
);
CREATE INDEX commercial_offers_collaboration_status_created_idx
  ON "commercial_offers"("collaboration_id", "status", "created_at");
CREATE TRIGGER commercial_offers_no_snapshot_rewrite BEFORE UPDATE ON "commercial_offers" FOR EACH ROW
WHEN (OLD.collaboration_id IS DISTINCT FROM NEW.collaboration_id
   OR OLD.parent_offer_id IS DISTINCT FROM NEW.parent_offer_id
   OR OLD.sequence IS DISTINCT FROM NEW.sequence
   OR OLD.commercial_hash IS DISTINCT FROM NEW.commercial_hash
   OR OLD.requirement_hash IS DISTINCT FROM NEW.requirement_hash
   OR OLD.snapshot IS DISTINCT FROM NEW.snapshot
   OR OLD.expires_at IS DISTINCT FROM NEW.expires_at
   OR OLD.created_by_user_id IS DISTINCT FROM NEW.created_by_user_id
   OR OLD.created_at IS DISTINCT FROM NEW.created_at)
EXECUTE FUNCTION prevent_append_only_change();

CREATE TABLE "commercial_offer_mcn_terms" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "commercial_offer_id" UUID NOT NULL REFERENCES "commercial_offers"("id") ON DELETE RESTRICT,
  "creator_management_relation_id" UUID NOT NULL REFERENCES "creator_management_relations"("id") ON DELETE RESTRICT,
  "mcn_organization_id" UUID NOT NULL REFERENCES "organizations"("id") ON DELETE RESTRICT,
  "type" "PriceItemType" NOT NULL CHECK ("type" IN ('MCN_COMMISSION', 'MCN_SERVICE_FEE')),
  "calculation_mode" "CommercialCalculationMode" NOT NULL,
  "calculation_base_amount_minor" BIGINT,
  "rate_basis_points" INTEGER CHECK ("rate_basis_points" BETWEEN 0 AND 10000),
  "amount_minor" BIGINT NOT NULL CHECK ("amount_minor" > 0),
  "currency" CHAR(3) NOT NULL,
  "visibility_scope" "PriceVisibilityScope" NOT NULL,
  "earned_condition" "EarnedCondition" NOT NULL,
  "refund_policy" "RefundPolicy" NOT NULL,
  "status" "CommercialOfferMcnTermStatus" NOT NULL DEFAULT 'PENDING',
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" > 0),
  "decided_at" TIMESTAMPTZ(6),
  "decided_by_user_id" UUID REFERENCES "users"("id") ON DELETE RESTRICT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE("commercial_offer_id", "type")
);
CREATE INDEX commercial_offer_mcn_terms_relation_idx ON "commercial_offer_mcn_terms"("creator_management_relation_id");
CREATE TRIGGER commercial_offer_mcn_terms_no_terms_rewrite BEFORE UPDATE ON "commercial_offer_mcn_terms" FOR EACH ROW
WHEN (OLD.commercial_offer_id IS DISTINCT FROM NEW.commercial_offer_id
   OR OLD.creator_management_relation_id IS DISTINCT FROM NEW.creator_management_relation_id
   OR OLD.mcn_organization_id IS DISTINCT FROM NEW.mcn_organization_id
   OR OLD.type IS DISTINCT FROM NEW.type
   OR OLD.calculation_mode IS DISTINCT FROM NEW.calculation_mode
   OR OLD.calculation_base_amount_minor IS DISTINCT FROM NEW.calculation_base_amount_minor
   OR OLD.rate_basis_points IS DISTINCT FROM NEW.rate_basis_points
   OR OLD.amount_minor IS DISTINCT FROM NEW.amount_minor
   OR OLD.currency IS DISTINCT FROM NEW.currency
   OR OLD.visibility_scope IS DISTINCT FROM NEW.visibility_scope
   OR OLD.earned_condition IS DISTINCT FROM NEW.earned_condition
   OR OLD.refund_policy IS DISTINCT FROM NEW.refund_policy
   OR OLD.created_at IS DISTINCT FROM NEW.created_at)
EXECUTE FUNCTION prevent_append_only_change();
