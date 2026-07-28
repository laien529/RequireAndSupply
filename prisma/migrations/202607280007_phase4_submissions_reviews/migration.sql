ALTER TYPE "CollaborationStatus" ADD VALUE IF NOT EXISTS 'CONTENT_SUBMITTED';
ALTER TYPE "CollaborationStatus" ADD VALUE IF NOT EXISTS 'REVISION_REQUIRED';
ALTER TYPE "CollaborationStatus" ADD VALUE IF NOT EXISTS 'APPROVED_TO_PUBLISH';
CREATE TYPE "SubmissionKind" AS ENUM ('CONTENT','ISSUE_RESOLUTION');
CREATE TYPE "ReviewRoundStatus" AS ENUM ('OPEN','COMPLETED');
CREATE TYPE "ReviewIssueSeverity" AS ENUM ('MINOR','MAJOR','CRITICAL');
CREATE TYPE "ReviewIssueStatus" AS ENUM ('OPEN','RESOLUTION_SUBMITTED','VERIFIED','CLASSIFIED_AS_NEW_REQUIREMENT');
CREATE TYPE "ReviewIssueEventType" AS ENUM ('OPENED','RESOLUTION_SUBMITTED','VERIFIED','RESOLUTION_REJECTED','CLASSIFIED_AS_NEW_REQUIREMENT');

CREATE TABLE submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  collaboration_id UUID NOT NULL REFERENCES collaborations(id) ON DELETE RESTRICT,
  requirement_snapshot_id UUID NOT NULL REFERENCES requirement_snapshots(id) ON DELETE RESTRICT,
  version INT NOT NULL CHECK (version > 0),
  kind "SubmissionKind" NOT NULL DEFAULT 'CONTENT',
  content_summary JSONB NOT NULL,
  created_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(collaboration_id, version)
);
CREATE TABLE submission_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID NOT NULL REFERENCES submissions(id) ON DELETE RESTRICT,
  object_key TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
  sha256 TEXT NOT NULL CHECK (sha256 ~ '^sha256:[0-9a-f]{64}$'),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(submission_id, object_key)
);
CREATE TABLE upload_authorizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  collaboration_id UUID NOT NULL REFERENCES collaborations(id) ON DELETE RESTRICT,
  creator_organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  object_key TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL,
  max_size_bytes BIGINT NOT NULL CHECK (max_size_bytes > 0),
  expires_at TIMESTAMPTZ(6) NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX upload_authorizations_collaboration_expiry_idx ON upload_authorizations(collaboration_id, expires_at);
CREATE TABLE review_rounds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  collaboration_id UUID NOT NULL REFERENCES collaborations(id) ON DELETE RESTRICT,
  submission_id UUID NOT NULL REFERENCES submissions(id) ON DELETE RESTRICT,
  status "ReviewRoundStatus" NOT NULL DEFAULT 'OPEN',
  created_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX review_rounds_collaboration_created_idx ON review_rounds(collaboration_id, created_at);
CREATE TABLE review_issues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  review_round_id UUID NOT NULL REFERENCES review_rounds(id) ON DELETE RESTRICT,
  collaboration_id UUID NOT NULL REFERENCES collaborations(id) ON DELETE RESTRICT,
  requirement_snapshot_id UUID REFERENCES requirement_snapshots(id) ON DELETE RESTRICT,
  requirement_id UUID,
  severity "ReviewIssueSeverity" NOT NULL,
  status "ReviewIssueStatus" NOT NULL DEFAULT 'OPEN',
  title TEXT NOT NULL,
  detail TEXT NOT NULL,
  version INT NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX review_issues_collaboration_status_severity_idx ON review_issues(collaboration_id, status, severity);
CREATE TABLE review_issue_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  review_issue_id UUID NOT NULL REFERENCES review_issues(id) ON DELETE RESTRICT,
  submission_id UUID REFERENCES submissions(id) ON DELETE RESTRICT,
  type "ReviewIssueEventType" NOT NULL,
  note TEXT,
  actor_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX review_issue_events_issue_created_idx ON review_issue_events(review_issue_id, created_at);

CREATE TRIGGER submissions_append_only BEFORE UPDATE OR DELETE ON submissions FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();
CREATE TRIGGER submission_assets_append_only BEFORE UPDATE OR DELETE ON submission_assets FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();
CREATE TRIGGER review_rounds_append_only BEFORE UPDATE OR DELETE ON review_rounds FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();
CREATE TRIGGER review_issue_events_append_only BEFORE UPDATE OR DELETE ON review_issue_events FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();
