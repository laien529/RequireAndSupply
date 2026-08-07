ALTER TABLE applications
  ADD COLUMN rejection_reason TEXT;

CREATE TYPE "McnProjectApplicationStatus" AS ENUM ('PENDING_REVIEW', 'APPROVED', 'REJECTED');

CREATE TABLE mcn_project_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES campaigns(id) ON DELETE RESTRICT,
  mcn_organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  requested_role "CampaignParticipantRole" NOT NULL,
  status "McnProjectApplicationStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
  rejection_reason TEXT,
  created_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  reviewed_by_user_id UUID REFERENCES users(id) ON DELETE RESTRICT,
  version INT NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT mcn_project_applications_campaign_mcn_unique UNIQUE (campaign_id, mcn_organization_id),
  CONSTRAINT mcn_project_applications_requested_role_check
    CHECK (requested_role IN ('MCN_OPERATOR', 'MCN_SUPPLIER'))
);

CREATE INDEX mcn_project_applications_mcn_status_idx
  ON mcn_project_applications (mcn_organization_id, status);
CREATE INDEX mcn_project_applications_campaign_status_idx
  ON mcn_project_applications (campaign_id, status);
