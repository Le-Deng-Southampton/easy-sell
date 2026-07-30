CREATE TABLE "software_licenses" (
    "id" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "code_last_4" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "max_devices" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "software_licenses_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "device_activations" (
    "id" TEXT NOT NULL,
    "license_id" TEXT NOT NULL,
    "device_hash" TEXT NOT NULL,
    "device_label" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "activated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMP(3) NOT NULL,
    "released_at" TIMESTAMP(3),

    CONSTRAINT "device_activations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "software_licenses_code_hash_key" ON "software_licenses"("code_hash");
CREATE UNIQUE INDEX "software_licenses_org_id_key" ON "software_licenses"("org_id");
CREATE INDEX "software_licenses_status_idx" ON "software_licenses"("status");
CREATE UNIQUE INDEX "device_activations_license_id_device_hash_key" ON "device_activations"("license_id", "device_hash");
CREATE INDEX "device_activations_license_id_status_idx" ON "device_activations"("license_id", "status");
