CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'DISABLED');
CREATE TYPE "OrganizationType" AS ENUM ('BRAND', 'CREATOR', 'MCN', 'PLATFORM');
CREATE TYPE "OrganizationStatus" AS ENUM ('ACTIVE', 'SUSPENDED');
CREATE TYPE "MembershipStatus" AS ENUM ('ACTIVE', 'DEACTIVATED');
CREATE TYPE "CreatorManagementRelationStatus" AS ENUM ('DRAFT', 'ACTIVE', 'SUSPENDED', 'TERMINATED');
CREATE TYPE "CreatorManagementRelationshipType" AS ENUM ('EXCLUSIVE_SIGNED', 'NON_EXCLUSIVE', 'PROJECT_BASED', 'MANAGED_ACCOUNT');
CREATE TYPE "McnDefaultFeeMode" AS ENUM ('NONE', 'PERCENTAGE', 'FIXED_PER_COLLABORATION');
CREATE TYPE "CampaignParticipantRole" AS ENUM ('BRAND_OWNER', 'PR_OPERATOR', 'MCN_OPERATOR', 'MCN_SUPPLIER', 'CREATOR_PERFORMER');
CREATE TYPE "CollaborationParticipantRole" AS ENUM ('BRAND_OWNER', 'PR_OPERATOR', 'MCN_OPERATOR', 'MCN_SUPPLIER', 'CREATOR_PERFORMER');

CREATE TABLE "users" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "email" CITEXT NOT NULL,
  "display_name" TEXT NOT NULL,
  "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "users_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "users_email_key" UNIQUE ("email"),
  CONSTRAINT "users_version_positive" CHECK ("version" > 0)
);

CREATE TABLE "organizations" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "name" TEXT NOT NULL,
  "type" "OrganizationType" NOT NULL,
  "status" "OrganizationStatus" NOT NULL DEFAULT 'ACTIVE',
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "organizations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "organizations_version_positive" CHECK ("version" > 0)
);
CREATE INDEX "organizations_type_status_idx" ON "organizations"("type", "status");

CREATE TABLE "memberships" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "status" "MembershipStatus" NOT NULL DEFAULT 'ACTIVE',
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "memberships_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "memberships_user_id_organization_id_key" UNIQUE ("user_id", "organization_id"),
  CONSTRAINT "memberships_version_positive" CHECK ("version" > 0),
  CONSTRAINT "memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "memberships_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "memberships_organization_id_status_idx" ON "memberships"("organization_id", "status");

CREATE TABLE "roles" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "roles_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "roles_code_key" UNIQUE ("code")
);

CREATE TABLE "permissions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "permissions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "permissions_code_key" UNIQUE ("code")
);

CREATE TABLE "role_permissions" (
  "role_id" UUID NOT NULL,
  "permission_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role_id", "permission_id"),
  CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "membership_roles" (
  "membership_id" UUID NOT NULL,
  "role_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "membership_roles_pkey" PRIMARY KEY ("membership_id", "role_id"),
  CONSTRAINT "membership_roles_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "membership_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "campaigns" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "owner_organization_id" UUID NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "campaigns_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "campaigns_version_positive" CHECK ("version" > 0),
  CONSTRAINT "campaigns_owner_organization_id_fkey" FOREIGN KEY ("owner_organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "campaigns_owner_organization_id_idx" ON "campaigns"("owner_organization_id");

CREATE TABLE "collaborations" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "campaign_id" UUID,
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "collaborations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "collaborations_version_positive" CHECK ("version" > 0),
  CONSTRAINT "collaborations_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "collaborations_campaign_id_idx" ON "collaborations"("campaign_id");

CREATE TABLE "campaign_participants" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "campaign_id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "role" "CampaignParticipantRole" NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "campaign_participants_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "campaign_participants_campaign_id_organization_id_role_key" UNIQUE ("campaign_id", "organization_id", "role"),
  CONSTRAINT "campaign_participants_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "campaign_participants_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "campaign_participants_organization_id_role_idx" ON "campaign_participants"("organization_id", "role");

CREATE TABLE "collaboration_participants" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "collaboration_id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "role" "CollaborationParticipantRole" NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "collaboration_participants_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "collaboration_participants_collaboration_id_organization_id_role_key" UNIQUE ("collaboration_id", "organization_id", "role"),
  CONSTRAINT "collaboration_participants_collaboration_id_fkey" FOREIGN KEY ("collaboration_id") REFERENCES "collaborations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "collaboration_participants_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "collaboration_participants_organization_id_role_idx" ON "collaboration_participants"("organization_id", "role");

CREATE TABLE "creator_management_relations" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "mcn_organization_id" UUID NOT NULL,
  "creator_organization_id" UUID NOT NULL,
  "relationship_type" "CreatorManagementRelationshipType" NOT NULL,
  "default_fee_mode" "McnDefaultFeeMode" NOT NULL DEFAULT 'NONE',
  "commission_rate_basis_points" INTEGER,
  "fixed_fee_amount_minor" BIGINT,
  "currency" CHAR(3) NOT NULL DEFAULT 'CNY',
  "effective_from" TIMESTAMPTZ(6) NOT NULL,
  "effective_to" TIMESTAMPTZ(6),
  "status" "CreatorManagementRelationStatus" NOT NULL DEFAULT 'DRAFT',
  "contract_reference" TEXT,
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_by_user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "creator_management_relations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "creator_management_relations_different_organizations" CHECK ("mcn_organization_id" <> "creator_organization_id"),
  CONSTRAINT "creator_management_relations_effective_period" CHECK ("effective_to" IS NULL OR "effective_to" > "effective_from"),
  CONSTRAINT "creator_management_relations_version_positive" CHECK ("version" > 0),
  CONSTRAINT "creator_management_relations_currency_format" CHECK ("currency" ~ '^[A-Z]{3}$'),
  CONSTRAINT "creator_management_relations_fee_shape" CHECK (
    ("default_fee_mode" = 'NONE' AND "commission_rate_basis_points" IS NULL AND "fixed_fee_amount_minor" IS NULL)
    OR ("default_fee_mode" = 'PERCENTAGE' AND "commission_rate_basis_points" BETWEEN 0 AND 10000 AND "fixed_fee_amount_minor" IS NULL)
    OR ("default_fee_mode" = 'FIXED_PER_COLLABORATION' AND "fixed_fee_amount_minor" >= 0 AND "commission_rate_basis_points" IS NULL)
  ),
  CONSTRAINT "creator_management_relations_mcn_organization_id_fkey" FOREIGN KEY ("mcn_organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "creator_management_relations_creator_organization_id_fkey" FOREIGN KEY ("creator_organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "creator_management_relations_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "creator_management_relations_mcn_organization_id_status_effective_from_idx" ON "creator_management_relations"("mcn_organization_id", "status", "effective_from");
CREATE INDEX "creator_management_relations_creator_organization_id_status_effective_from_idx" ON "creator_management_relations"("creator_organization_id", "status", "effective_from");
ALTER TABLE "creator_management_relations"
  ADD CONSTRAINT "creator_management_relations_active_period_no_overlap"
  EXCLUDE USING gist (
    "mcn_organization_id" WITH =,
    "creator_organization_id" WITH =,
    "relationship_type" WITH =,
    tstzrange("effective_from", COALESCE("effective_to", 'infinity'::timestamptz), '[)') WITH &&
  ) WHERE ("status" = 'ACTIVE');

CREATE TABLE "domain_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "event_type" TEXT NOT NULL,
  "aggregate_type" TEXT NOT NULL,
  "aggregate_id" UUID NOT NULL,
  "aggregate_version" INTEGER NOT NULL,
  "payload" JSONB NOT NULL,
  "trace_id" TEXT NOT NULL,
  "actor_user_id" UUID,
  "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "domain_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "domain_events_aggregate_version_positive" CHECK ("aggregate_version" > 0),
  CONSTRAINT "domain_events_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "domain_events_aggregate_type_aggregate_id_occurred_at_idx" ON "domain_events"("aggregate_type", "aggregate_id", "occurred_at");

CREATE TABLE "outbox_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "domain_event_id" UUID NOT NULL,
  "event_type" TEXT NOT NULL,
  "aggregate_type" TEXT NOT NULL,
  "aggregate_id" UUID NOT NULL,
  "payload" JSONB NOT NULL,
  "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "published_at" TIMESTAMPTZ(6),
  "attempts" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "outbox_events_domain_event_id_key" UNIQUE ("domain_event_id"),
  CONSTRAINT "outbox_events_attempts_nonnegative" CHECK ("attempts" >= 0),
  CONSTRAINT "outbox_events_domain_event_id_fkey" FOREIGN KEY ("domain_event_id") REFERENCES "domain_events"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "outbox_events_published_at_occurred_at_idx" ON "outbox_events"("published_at", "occurred_at");

CREATE TABLE "operation_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "actor_user_id" UUID,
  "organization_id" UUID,
  "action" TEXT NOT NULL,
  "target_type" TEXT NOT NULL,
  "target_id" UUID NOT NULL,
  "metadata" JSONB NOT NULL,
  "trace_id" TEXT NOT NULL,
  "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "operation_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "operation_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "operation_logs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "operation_logs_target_type_target_id_occurred_at_idx" ON "operation_logs"("target_type", "target_id", "occurred_at");
CREATE INDEX "operation_logs_organization_id_occurred_at_idx" ON "operation_logs"("organization_id", "occurred_at");

CREATE TABLE "idempotency_records" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "scope" TEXT NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "request_hash" TEXT NOT NULL,
  "response" JSONB NOT NULL,
  "actor_user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "idempotency_records_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "idempotency_records_scope_idempotency_key_key" UNIQUE ("scope", "idempotency_key"),
  CONSTRAINT "idempotency_records_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE FUNCTION prevent_append_only_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME USING ERRCODE = '55000';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER domain_events_append_only BEFORE UPDATE OR DELETE ON "domain_events"
  FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();
CREATE TRIGGER operation_logs_append_only BEFORE UPDATE OR DELETE ON "operation_logs"
  FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();
CREATE TRIGGER idempotency_records_append_only BEFORE UPDATE OR DELETE ON "idempotency_records"
  FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();
CREATE TRIGGER outbox_events_no_delete BEFORE DELETE ON "outbox_events"
  FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();
