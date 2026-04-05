-- Fix T4-08: add compound unique constraint to VehicleKPI to enable atomic upsert
-- and prevent duplicate rows from concurrent saveVehicleKPI calls.
CREATE UNIQUE INDEX IF NOT EXISTS "uq_VehicleKPI_vehicleId_date"
  ON "VehicleKPI"("vehicleId", "date");
