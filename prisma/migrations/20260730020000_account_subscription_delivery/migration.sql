ALTER TABLE "subscriptions"
ADD COLUMN "current_period_starts_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN "current_period_ends_at" TIMESTAMP(3),
ADD COLUMN "cancel_at_period_end" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "subscriptions_org_id_status_current_period_ends_at_idx"
ON "subscriptions"("org_id", "status", "current_period_ends_at");
