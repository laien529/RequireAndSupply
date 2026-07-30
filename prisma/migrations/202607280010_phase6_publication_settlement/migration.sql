ALTER TYPE "CollaborationStatus" ADD VALUE IF NOT EXISTS 'PUBLISHED';
ALTER TYPE "CollaborationStatus" ADD VALUE IF NOT EXISTS 'VERIFYING';
ALTER TYPE "CollaborationStatus" ADD VALUE IF NOT EXISTS 'AWAITING_ACCEPTANCE';
ALTER TYPE "CollaborationStatus" ADD VALUE IF NOT EXISTS 'SETTLING';
ALTER TYPE "CollaborationStatus" ADD VALUE IF NOT EXISTS 'SETTLED';
ALTER TYPE "CollaborationStatus" ADD VALUE IF NOT EXISTS 'PARTIALLY_SETTLED';

CREATE TYPE "PublicationStatus" AS ENUM ('SUBMITTED','VERIFYING','VERIFIED','FAILED');
CREATE TYPE "PublicationCheckResult" AS ENUM ('PASSED','FAILED');
CREATE TYPE "SettlementStatus" AS ENUM ('PENDING','PROCESSING','COMPLETED','PARTIALLY_SETTLED','FAILED','BLOCKED');
CREATE TYPE "SettlementLineStatus" AS ENUM ('PENDING','PROCESSING','COMPLETED','FAILED','BLOCKED');
CREATE TYPE "SettlementLineType" AS ENUM ('CREATOR','MCN','PLATFORM');
CREATE TYPE "SettlementAttemptStatus" AS ENUM ('SUCCEEDED','FAILED');

CREATE TABLE publications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  collaboration_id UUID NOT NULL REFERENCES collaborations(id) ON DELETE RESTRICT,
  submitted_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  publication_url TEXT NOT NULL,
  evidence JSONB NOT NULL,
  status "PublicationStatus" NOT NULL DEFAULT 'SUBMITTED',
  version INT NOT NULL DEFAULT 1 CHECK (version > 0),
  verified_at TIMESTAMPTZ(6),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX publications_collaboration_created_idx ON publications(collaboration_id, created_at);

CREATE TABLE publication_checks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  publication_id UUID NOT NULL REFERENCES publications(id) ON DELETE RESTRICT,
  checked_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  check_type TEXT NOT NULL,
  result "PublicationCheckResult" NOT NULL,
  evidence JSONB NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX publication_checks_publication_created_idx ON publication_checks(publication_id, created_at);
CREATE TRIGGER publication_checks_append_only BEFORE UPDATE OR DELETE ON publication_checks FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();

CREATE TABLE settlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  collaboration_id UUID NOT NULL UNIQUE REFERENCES collaborations(id) ON DELETE RESTRICT,
  commercial_version_id UUID NOT NULL REFERENCES commercial_versions(id) ON DELETE RESTRICT,
  status "SettlementStatus" NOT NULL DEFAULT 'PENDING',
  snapshot JSONB NOT NULL,
  accepted_at TIMESTAMPTZ(6) NOT NULL,
  version INT NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX settlements_status_created_idx ON settlements(status, created_at);

CREATE TABLE settlement_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  settlement_id UUID NOT NULL REFERENCES settlements(id) ON DELETE RESTRICT,
  beneficiary_organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  type "SettlementLineType" NOT NULL,
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  currency CHAR(3) NOT NULL,
  status "SettlementLineStatus" NOT NULL DEFAULT 'PENDING',
  snapshot JSONB NOT NULL,
  version INT NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(settlement_id, beneficiary_organization_id, currency)
);
CREATE INDEX settlement_lines_settlement_status_idx ON settlement_lines(settlement_id, status);

CREATE TABLE settlement_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  settlement_line_id UUID NOT NULL REFERENCES settlement_lines(id) ON DELETE RESTRICT,
  idempotency_key TEXT NOT NULL UNIQUE,
  status "SettlementAttemptStatus" NOT NULL,
  provider_reference TEXT UNIQUE,
  failure_code TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ((status = 'SUCCEEDED' AND provider_reference IS NOT NULL AND failure_code IS NULL)
      OR (status = 'FAILED' AND provider_reference IS NULL AND failure_code IS NOT NULL))
);
CREATE INDEX settlement_attempts_line_created_idx ON settlement_attempts(settlement_line_id, created_at);
CREATE TRIGGER settlement_attempts_append_only BEFORE UPDATE OR DELETE ON settlement_attempts FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();

-- Evidence, settlement snapshots and lines are immutable; only their lifecycle state/version may advance.
CREATE TRIGGER publications_no_evidence_rewrite BEFORE UPDATE ON publications FOR EACH ROW
WHEN (OLD.collaboration_id IS DISTINCT FROM NEW.collaboration_id OR OLD.submitted_by_user_id IS DISTINCT FROM NEW.submitted_by_user_id OR OLD.publication_url IS DISTINCT FROM NEW.publication_url OR OLD.evidence IS DISTINCT FROM NEW.evidence OR OLD.created_at IS DISTINCT FROM NEW.created_at)
EXECUTE FUNCTION prevent_append_only_change();
CREATE TRIGGER settlements_no_snapshot_rewrite BEFORE UPDATE ON settlements FOR EACH ROW
WHEN (OLD.collaboration_id IS DISTINCT FROM NEW.collaboration_id OR OLD.commercial_version_id IS DISTINCT FROM NEW.commercial_version_id OR OLD.snapshot IS DISTINCT FROM NEW.snapshot OR OLD.accepted_at IS DISTINCT FROM NEW.accepted_at OR OLD.created_at IS DISTINCT FROM NEW.created_at)
EXECUTE FUNCTION prevent_append_only_change();
CREATE TRIGGER settlement_lines_no_snapshot_rewrite BEFORE UPDATE ON settlement_lines FOR EACH ROW
WHEN (OLD.settlement_id IS DISTINCT FROM NEW.settlement_id OR OLD.beneficiary_organization_id IS DISTINCT FROM NEW.beneficiary_organization_id OR OLD.type IS DISTINCT FROM NEW.type OR OLD.amount_minor IS DISTINCT FROM NEW.amount_minor OR OLD.currency IS DISTINCT FROM NEW.currency OR OLD.snapshot IS DISTINCT FROM NEW.snapshot OR OLD.created_at IS DISTINCT FROM NEW.created_at)
EXECUTE FUNCTION prevent_append_only_change();
