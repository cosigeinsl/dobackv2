-- Add organizationId to models that lacked multi-tenant isolation
-- These columns are nullable to allow backfill of existing data

-- VehicleKPI
ALTER TABLE "VehicleKPI" ADD COLUMN "organizationId" TEXT;
CREATE INDEX "idx_VehicleKPI_organizationId" ON "VehicleKPI"("organizationId");
ALTER TABLE "VehicleKPI" ADD CONSTRAINT "VehicleKPI_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ParkKPI
ALTER TABLE "ParkKPI" ADD COLUMN "organizationId" TEXT;
CREATE INDEX "idx_ParkKPI_organizationId" ON "ParkKPI"("organizationId");
ALTER TABLE "ParkKPI" ADD CONSTRAINT "ParkKPI_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- RealtimePosition
ALTER TABLE "RealtimePosition" ADD COLUMN "organizationId" TEXT;
CREATE INDEX "idx_RealtimePosition_organizationId" ON "RealtimePosition"("organizationId");
ALTER TABLE "RealtimePosition" ADD CONSTRAINT "RealtimePosition_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- stability_events
ALTER TABLE "stability_events" ADD COLUMN "organizationId" TEXT;
CREATE INDEX "idx_stability_events_organizationId" ON "stability_events"("organizationId");
ALTER TABLE "stability_events" ADD CONSTRAINT "stability_events_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- BACKFILL: populate organizationId from the related vehicle/park/session
UPDATE "VehicleKPI" SET "organizationId" = v."organizationId"
  FROM "Vehicle" v WHERE "VehicleKPI"."vehicleId" = v."id" AND "VehicleKPI"."organizationId" IS NULL;

UPDATE "ParkKPI" SET "organizationId" = p."organizationId"
  FROM "Park" p WHERE "ParkKPI"."parkId" = p."id" AND "ParkKPI"."organizationId" IS NULL;

UPDATE "RealtimePosition" SET "organizationId" = v."organizationId"
  FROM "Vehicle" v WHERE "RealtimePosition"."vehicleId" = v."id" AND "RealtimePosition"."organizationId" IS NULL;

UPDATE "stability_events" SET "organizationId" = s."organizationId"
  FROM "Session" s WHERE "stability_events"."session_id" = s."id" AND "stability_events"."organizationId" IS NULL;
