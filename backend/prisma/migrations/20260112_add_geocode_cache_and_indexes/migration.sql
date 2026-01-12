-- CreateTable: GeocodeCache
CREATE TABLE IF NOT EXISTS "GeocodeCache" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "latitude" DECIMAL(8,4) NOT NULL,
    "longitude" DECIMAL(9,4) NOT NULL,
    "address" TEXT NOT NULL,
    "provider" VARCHAR(50) DEFAULT 'nominatim',
    "quality" VARCHAR(20),
    "createdAt" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GeocodeCache_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: GeocodeCache
CREATE UNIQUE INDEX IF NOT EXISTS "unique_coordinates" ON "GeocodeCache"("latitude", "longitude");
CREATE INDEX IF NOT EXISTS "idx_geocode_cache_coords" ON "GeocodeCache"("latitude", "longitude");
CREATE INDEX IF NOT EXISTS "idx_geocode_cache_created" ON "GeocodeCache"("createdAt");

-- AlterTable: OrganizationConfig - Add automated reports fields
ALTER TABLE "OrganizationConfig" 
ADD COLUMN IF NOT EXISTS "automatedReportsEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "automatedReportsFrequency" TEXT,
ADD COLUMN IF NOT EXISTS "automatedReportsRecipients" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN IF NOT EXISTS "automatedReportsLastSent" TIMESTAMP(3);

-- CreateIndex: Performance indexes
CREATE INDEX IF NOT EXISTS "idx_adv_kpi_org_vehicle_date" ON "AdvancedVehicleKPI"("organizationId", "vehicleId", "date" DESC);
CREATE INDEX IF NOT EXISTS "idx_geofence_org_enabled" ON "Geofence"("organizationId", "enabled");
CREATE INDEX IF NOT EXISTS "idx_gps_measurement_session_timestamp" ON "GpsMeasurement"("sessionId", "timestamp");
CREATE INDEX IF NOT EXISTS "idx_rotativo_measurement_session_timestamp" ON "RotativoMeasurement"("sessionId", "timestamp");
CREATE INDEX IF NOT EXISTS "idx_stability_measurement_session_timestamp" ON "StabilityMeasurement"("sessionId", "timestamp");
CREATE INDEX IF NOT EXISTS "idx_stability_measurement_timestamp" ON "StabilityMeasurement"("timestamp");
CREATE INDEX IF NOT EXISTS "idx_speed_violations_session_timestamp" ON "speed_violations"("sessionId", "timestamp");
CREATE INDEX IF NOT EXISTS "idx_speed_org_type_time" ON "speed_violations"("organizationId", "violationType", "timestamp" DESC);
CREATE INDEX IF NOT EXISTS "idx_stability_events_session_timestamp" ON "stability_events"("session_id", "timestamp");
CREATE INDEX IF NOT EXISTS "idx_stability_session_sev_time" ON "stability_events"("session_id", "severity", "timestamp" DESC);

-- CreateIndex: Additional Session indexes
CREATE INDEX IF NOT EXISTS "Session_organizationId_idx" ON "Session"("organizationId");
CREATE INDEX IF NOT EXISTS "Session_organizationId_startTime_idx" ON "Session"("organizationId", "startTime");
CREATE INDEX IF NOT EXISTS "Session_vehicleId_startTime_idx" ON "Session"("vehicleId", "startTime");
