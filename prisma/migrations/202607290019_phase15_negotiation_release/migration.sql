ALTER TYPE "CollaborationStatus" ADD VALUE 'NEGOTIATION_CLOSED' BEFORE 'IN_PROGRESS';
CREATE TYPE "CollaborationSelectionReleaseReason" AS ENUM (
  'OFFER_EXPIRED',
  'SELECTION_EXPIRED',
  'CREATOR_DECLINED',
  'MERCHANT_REJECTED_COUNTEROFFER',
  'MCN_TERM_REJECTED'
);

CREATE TABLE "collaboration_selection_releases" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "collaboration_id" UUID NOT NULL UNIQUE REFERENCES "collaborations"("id") ON DELETE RESTRICT,
  "application_id" UUID NOT NULL REFERENCES "applications"("id") ON DELETE RESTRICT,
  "task_id" UUID NOT NULL REFERENCES "tasks"("id") ON DELETE RESTRICT,
  "commercial_offer_id" UUID REFERENCES "commercial_offers"("id") ON DELETE RESTRICT,
  "reason" "CollaborationSelectionReleaseReason" NOT NULL,
  "collaboration_version_before" INTEGER NOT NULL CHECK ("collaboration_version_before" > 0),
  "application_version_before" INTEGER NOT NULL CHECK ("application_version_before" > 0),
  "task_version_before" INTEGER NOT NULL CHECK ("task_version_before" > 0),
  "released_by_user_id" UUID REFERENCES "users"("id") ON DELETE RESTRICT,
  "released_by_worker" BOOLEAN NOT NULL DEFAULT false,
  "released_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (("released_by_worker" AND "released_by_user_id" IS NULL)
      OR (NOT "released_by_worker" AND "released_by_user_id" IS NOT NULL))
);
CREATE INDEX collaboration_selection_releases_task_released_idx
  ON "collaboration_selection_releases"("task_id", "released_at");
CREATE TRIGGER collaboration_selection_releases_append_only
  BEFORE UPDATE OR DELETE ON "collaboration_selection_releases"
  FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();
