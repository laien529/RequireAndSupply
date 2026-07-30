CREATE TABLE "notification_preferences" (
  "user_id" UUID NOT NULL,
  "email_enabled" BOOLEAN NOT NULL DEFAULT true,
  "push_enabled" BOOLEAN NOT NULL DEFAULT false,
  "push_endpoint" TEXT,
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("user_id"),
  CONSTRAINT "notification_preferences_version_positive" CHECK ("version" > 0),
  CONSTRAINT "notification_preferences_push_endpoint_required" CHECK (NOT "push_enabled" OR "push_endpoint" IS NOT NULL),
  CONSTRAINT "notification_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT
);

CREATE TABLE "notification_delivery_jobs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "notification_id" UUID NOT NULL,
  "channel" TEXT NOT NULL,
  "destination" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "available_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "locked_at" TIMESTAMPTZ(6),
  "locked_by" TEXT,
  "delivered_at" TIMESTAMPTZ(6),
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "notification_delivery_jobs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "notification_delivery_jobs_notification_id_channel_key" UNIQUE ("notification_id", "channel"),
  CONSTRAINT "notification_delivery_jobs_status_valid" CHECK ("status" IN ('PENDING', 'RETRY_SCHEDULED', 'DELIVERED')),
  CONSTRAINT "notification_delivery_jobs_attempts_nonnegative" CHECK ("attempts" >= 0),
  CONSTRAINT "notification_delivery_jobs_version_positive" CHECK ("version" > 0),
  CONSTRAINT "notification_delivery_jobs_notification_id_fkey" FOREIGN KEY ("notification_id") REFERENCES "notifications"("id") ON DELETE RESTRICT
);
CREATE INDEX "notification_delivery_jobs_status_available_at_idx" ON "notification_delivery_jobs"("status", "available_at");

CREATE TABLE "notification_delivery_attempts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "delivery_job_id" UUID NOT NULL,
  "attempt_number" INTEGER NOT NULL,
  "status" TEXT NOT NULL,
  "provider_reference" TEXT,
  "failure_code" TEXT,
  "failure_detail" TEXT,
  "attempted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "notification_delivery_attempts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "notification_delivery_attempts_delivery_job_id_attempt_number_key" UNIQUE ("delivery_job_id", "attempt_number"),
  CONSTRAINT "notification_delivery_attempts_status_valid" CHECK ("status" IN ('DELIVERED', 'FAILED')),
  CONSTRAINT "notification_delivery_attempts_attempt_number_positive" CHECK ("attempt_number" > 0),
  CONSTRAINT "notification_delivery_attempts_delivery_job_id_fkey" FOREIGN KEY ("delivery_job_id") REFERENCES "notification_delivery_jobs"("id") ON DELETE RESTRICT
);
CREATE INDEX "notification_delivery_attempts_delivery_job_id_attempted_at_idx" ON "notification_delivery_attempts"("delivery_job_id", "attempted_at");
CREATE TRIGGER notification_delivery_attempts_append_only BEFORE UPDATE OR DELETE ON "notification_delivery_attempts" FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();
