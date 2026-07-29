CREATE TABLE "publication_url_check_jobs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "publication_id" UUID NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING', "attempts" INTEGER NOT NULL DEFAULT 0,
  "available_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "locked_at" TIMESTAMPTZ(6), "locked_by" TEXT,
  "version" INTEGER NOT NULL DEFAULT 1, "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "publication_url_check_jobs_pkey" PRIMARY KEY ("id"), CONSTRAINT "publication_url_check_jobs_publication_id_key" UNIQUE ("publication_id"),
  CONSTRAINT "publication_url_check_jobs_status_valid" CHECK ("status" IN ('PENDING','RETRY_SCHEDULED','COMPLETED')),
  CONSTRAINT "publication_url_check_jobs_attempts_nonnegative" CHECK ("attempts" >= 0), CONSTRAINT "publication_url_check_jobs_version_positive" CHECK ("version" > 0),
  CONSTRAINT "publication_url_check_jobs_publication_id_fkey" FOREIGN KEY ("publication_id") REFERENCES "publications"("id") ON DELETE RESTRICT
);
CREATE INDEX "publication_url_check_jobs_status_available_at_idx" ON "publication_url_check_jobs"("status","available_at");
CREATE TABLE "publication_url_checks" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "publication_id" UUID NOT NULL, "result" TEXT NOT NULL,
  "final_url" TEXT, "http_status" INTEGER, "failure_code" TEXT, "checked_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "publication_url_checks_pkey" PRIMARY KEY ("id"), CONSTRAINT "publication_url_checks_result_valid" CHECK ("result" IN ('AVAILABLE','UNAVAILABLE','RETRYABLE_FAILURE')),
  CONSTRAINT "publication_url_checks_shape" CHECK (("result" = 'AVAILABLE' AND "final_url" IS NOT NULL AND "http_status" IS NOT NULL AND "failure_code" IS NULL) OR ("result" IN ('UNAVAILABLE','RETRYABLE_FAILURE') AND "failure_code" IS NOT NULL)),
  CONSTRAINT "publication_url_checks_publication_id_fkey" FOREIGN KEY ("publication_id") REFERENCES "publications"("id") ON DELETE RESTRICT
);
CREATE INDEX "publication_url_checks_publication_id_checked_at_idx" ON "publication_url_checks"("publication_id","checked_at");
CREATE TRIGGER publication_url_checks_append_only BEFORE UPDATE OR DELETE ON "publication_url_checks" FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();
