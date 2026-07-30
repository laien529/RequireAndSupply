-- Phase 12 keeps marketplace discovery read-only.  This is a rebuildable projection,
-- not a new source of truth for task, escrow, application, or collaboration state.
CREATE TABLE "marketplace_task_search_projections" (
  "task_id" UUID NOT NULL,
  "campaign_id" UUID NOT NULL,
  "title" TEXT NOT NULL,
  "creator_fee_amount_minor" BIGINT NOT NULL,
  "currency" CHAR(3) NOT NULL,
  "capacity" INTEGER NOT NULL,
  "available_slots" INTEGER NOT NULL,
  "requirements" JSONB NOT NULL,
  "is_recruiting" BOOLEAN NOT NULL,
  "is_escrow_funded" BOOLEAN NOT NULL,
  "last_event_occurred_at" TIMESTAMPTZ(6) NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "marketplace_task_search_projections_pkey" PRIMARY KEY ("task_id"),
  CONSTRAINT "marketplace_task_search_projections_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE RESTRICT,
  CONSTRAINT "marketplace_task_search_projections_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE RESTRICT,
  CONSTRAINT "marketplace_task_search_projections_available_slots_nonnegative" CHECK ("available_slots" >= 0),
  CONSTRAINT "marketplace_task_search_projections_capacity_positive" CHECK ("capacity" > 0),
  CONSTRAINT "marketplace_task_search_projections_currency_format" CHECK ("currency" ~ '^[A-Z]{3}$'),
  CONSTRAINT "marketplace_task_search_projections_version_positive" CHECK ("version" > 0)
);

CREATE INDEX "marketplace_task_search_projections_available_idx"
  ON "marketplace_task_search_projections" ("updated_at" DESC, "task_id")
  WHERE "is_recruiting" AND "is_escrow_funded" AND "available_slots" > 0;

-- Existing outbox rows may already be published when this consumer is introduced.
-- Seed the rebuildable projection once; the Phase 12 outbox consumer maintains it after deploy.
INSERT INTO "marketplace_task_search_projections" (
  "task_id", "campaign_id", "title", "creator_fee_amount_minor", "currency", "capacity",
  "available_slots", "requirements", "is_recruiting", "is_escrow_funded",
  "last_event_occurred_at"
)
SELECT
  t.id,
  t.campaign_id,
  t.title,
  t.creator_fee_amount_minor,
  t.currency,
  t.capacity,
  GREATEST(t.capacity - selected.selected_count, 0),
  COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'type', r.type::text,
        'title', r.title,
        'detail', r.detail,
        'required', r.required
      ) ORDER BY r.sort_order
    ) FILTER (WHERE r.id IS NOT NULL),
    '[]'::jsonb
  ),
  t.status = 'RECRUITING',
  COALESCE(e.funded_amount_minor > e.released_amount_minor + e.refunded_amount_minor, false),
  t.updated_at
FROM "tasks" t
LEFT JOIN "escrow_balances" e ON e.task_id = t.id
LEFT JOIN LATERAL (
  SELECT COUNT(*)::int AS selected_count
  FROM "collaborations" c
  WHERE c.task_id = t.id AND c.status IN ('SELECTED', 'IN_PROGRESS')
) selected ON true
LEFT JOIN "task_requirements" r ON r.task_id = t.id
GROUP BY t.id, e.funded_amount_minor, e.released_amount_minor, e.refunded_amount_minor, selected.selected_count;
