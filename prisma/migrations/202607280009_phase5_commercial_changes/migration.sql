ALTER TYPE "PriceItemType" ADD VALUE IF NOT EXISTS 'EXTRA';
ALTER TYPE "PriceItemType" ADD VALUE IF NOT EXISTS 'REVERSAL';
ALTER TYPE "FundAllocationType" ADD VALUE IF NOT EXISTS 'EXTRA';
CREATE TYPE "ChangeProposalStatus" AS ENUM ('PROPOSED','ACCEPTED_PENDING_FUNDING','EFFECTIVE','REJECTED','EXPIRED','CANCELLED');

ALTER TABLE price_items ADD COLUMN source_price_item_id UUID REFERENCES price_items(id) ON DELETE RESTRICT;
CREATE INDEX price_items_source_price_item_id_idx ON price_items(source_price_item_id) WHERE source_price_item_id IS NOT NULL;

CREATE TABLE change_proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  collaboration_id UUID NOT NULL REFERENCES collaborations(id) ON DELETE RESTRICT,
  source_review_issue_id UUID NOT NULL UNIQUE REFERENCES review_issues(id) ON DELETE RESTRICT,
  created_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  requested_requirements JSONB NOT NULL,
  additional_creator_fee_amount_minor BIGINT NOT NULL DEFAULT 0 CHECK (additional_creator_fee_amount_minor >= 0),
  additional_mcn_service_fee_amount_minor BIGINT NOT NULL DEFAULT 0 CHECK (additional_mcn_service_fee_amount_minor >= 0),
  currency CHAR(3) NOT NULL,
  deadline_extension_hours INT NOT NULL DEFAULT 0 CHECK (deadline_extension_hours >= 0),
  expires_at TIMESTAMPTZ(6) NOT NULL,
  status "ChangeProposalStatus" NOT NULL DEFAULT 'PROPOSED',
  version INT NOT NULL DEFAULT 1 CHECK (version > 0),
  effective_commercial_version_id UUID UNIQUE REFERENCES commercial_versions(id) ON DELETE RESTRICT,
  decided_at TIMESTAMPTZ(6),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX change_proposals_collaboration_status_created_idx ON change_proposals(collaboration_id, status, created_at);

-- Commercial versions, price items, and allocations stay append-only. Proposals
-- retain an auditable decision state but never replace the frozen requirements or review records.
CREATE TRIGGER change_proposals_no_source_rewrite
BEFORE UPDATE ON change_proposals
FOR EACH ROW WHEN (OLD.source_review_issue_id IS DISTINCT FROM NEW.source_review_issue_id
                   OR OLD.collaboration_id IS DISTINCT FROM NEW.collaboration_id
                   OR OLD.requested_requirements IS DISTINCT FROM NEW.requested_requirements
                   OR OLD.additional_creator_fee_amount_minor IS DISTINCT FROM NEW.additional_creator_fee_amount_minor
                   OR OLD.additional_mcn_service_fee_amount_minor IS DISTINCT FROM NEW.additional_mcn_service_fee_amount_minor
                   OR OLD.currency IS DISTINCT FROM NEW.currency
                   OR OLD.deadline_extension_hours IS DISTINCT FROM NEW.deadline_extension_hours
                   OR OLD.expires_at IS DISTINCT FROM NEW.expires_at)
EXECUTE FUNCTION prevent_append_only_change();
