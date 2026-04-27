-- Remove dangerous CASCADE on Session FKs to prevent mass deletion when Organization/Vehicle is deleted.
-- Session.organizationId and Session.vehicleId: RESTRICT (or NO ACTION) so that deleting an org/vehicle
-- fails if sessions exist, instead of cascading and wiping all session data.

-- Session.organizationId -> Organization
ALTER TABLE "Session" DROP CONSTRAINT IF EXISTS "Session_organizationId_fkey";
ALTER TABLE "Session" ADD CONSTRAINT "Session_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Session.vehicleId -> Vehicle
ALTER TABLE "Session" DROP CONSTRAINT IF EXISTS "Session_vehicleId_fkey";
ALTER TABLE "Session" ADD CONSTRAINT "Session_vehicleId_fkey"
  FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
