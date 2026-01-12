-- Add performance indexes for Sprint 1
-- Created manually due to shadow database conflict

-- Index for AdvancedVehicleKPI (organizationId + vehicleId + date)
CREATE INDEX IF NOT EXISTS "idx_adv_kpi_org_vehicle_date" 
ON "AdvancedVehicleKPI"("organizationId", "vehicleId", "date" DESC);

-- Index for speed_violations (organizationId + violationType + timestamp)
CREATE INDEX IF NOT EXISTS "idx_speed_org_type_time" 
ON "speed_violations"("organizationId", "violationType", "timestamp" DESC);

-- Index for stability_events (session_id + severity + timestamp)
CREATE INDEX IF NOT EXISTS "idx_stability_session_sev_time" 
ON "stability_events"("session_id", "severity", "timestamp" DESC);
