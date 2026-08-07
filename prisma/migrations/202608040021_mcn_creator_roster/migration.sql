CREATE TYPE "McnCreatorRecordStatus" AS ENUM ('ACTIVE', 'ARCHIVED');
CREATE TYPE "McnCreatorAssessmentTag" AS ENUM ('PREFERRED', 'CAUTION', 'NOT_RECOMMENDED');

CREATE TABLE "mcn_creator_records" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "mcn_organization_id" UUID NOT NULL,
  "creator_organization_id" UUID,
  "display_name" TEXT NOT NULL,
  "contact_reference" TEXT,
  "profile_note" TEXT,
  "status" "McnCreatorRecordStatus" NOT NULL DEFAULT 'ACTIVE',
  "version" INTEGER NOT NULL DEFAULT 1,
  "archived_at" TIMESTAMPTZ(6),
  "created_by_user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "mcn_creator_records_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "mcn_creator_records_version_positive" CHECK ("version" > 0),
  CONSTRAINT "mcn_creator_records_display_name_not_blank" CHECK (length(btrim("display_name")) > 0),
  CONSTRAINT "mcn_creator_records_mcn_organization_id_fkey" FOREIGN KEY ("mcn_organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "mcn_creator_records_creator_organization_id_fkey" FOREIGN KEY ("creator_organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "mcn_creator_records_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "mcn_creator_records_mcn_organization_id_creator_organization_id_key" UNIQUE ("mcn_organization_id", "creator_organization_id")
);
CREATE INDEX "mcn_creator_records_mcn_organization_id_status_created_at_idx" ON "mcn_creator_records"("mcn_organization_id", "status", "created_at");

CREATE TABLE "mcn_creator_assessments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "mcn_creator_record_id" UUID NOT NULL,
  "tag" "McnCreatorAssessmentTag" NOT NULL,
  "reason" TEXT NOT NULL,
  "related_collaboration_id" UUID,
  "assessed_by_user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "mcn_creator_assessments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "mcn_creator_assessments_reason_not_blank" CHECK (length(btrim("reason")) > 0),
  CONSTRAINT "mcn_creator_assessments_mcn_creator_record_id_fkey" FOREIGN KEY ("mcn_creator_record_id") REFERENCES "mcn_creator_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "mcn_creator_assessments_related_collaboration_id_fkey" FOREIGN KEY ("related_collaboration_id") REFERENCES "collaborations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "mcn_creator_assessments_assessed_by_user_id_fkey" FOREIGN KEY ("assessed_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "mcn_creator_assessments_mcn_creator_record_id_created_at_idx" ON "mcn_creator_assessments"("mcn_creator_record_id", "created_at");
CREATE INDEX "mcn_creator_assessments_related_collaboration_id_idx" ON "mcn_creator_assessments"("related_collaboration_id");
CREATE TRIGGER mcn_creator_assessments_append_only BEFORE UPDATE OR DELETE ON "mcn_creator_assessments" FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();

-- Existing MCN–creator relations become linked roster records. External records remain provider-private.
INSERT INTO "mcn_creator_records" ("id", "mcn_organization_id", "creator_organization_id", "display_name", "status", "created_by_user_id", "created_at", "updated_at")
SELECT gen_random_uuid(), r."mcn_organization_id", r."creator_organization_id", o."name",
       CASE WHEN r."status" = 'TERMINATED' THEN 'ARCHIVED'::"McnCreatorRecordStatus" ELSE 'ACTIVE'::"McnCreatorRecordStatus" END,
       r."created_by_user_id", r."created_at", r."updated_at"
FROM "creator_management_relations" r
JOIN "organizations" o ON o."id" = r."creator_organization_id"
ON CONFLICT ("mcn_organization_id", "creator_organization_id") DO NOTHING;
