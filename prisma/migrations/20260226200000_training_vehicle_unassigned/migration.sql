-- AlterEnum: add UNASSIGNED to TrainingStatus
ALTER TYPE "TrainingStatus" ADD VALUE 'UNASSIGNED';

-- AlterEnum: add new values to TrainingAuditAction
ALTER TYPE "TrainingAuditAction" ADD VALUE 'SESSION_UNASSIGNED';
ALTER TYPE "TrainingAuditAction" ADD VALUE 'SESSION_ASSIGNED';
ALTER TYPE "TrainingAuditAction" ADD VALUE 'SESSION_AUTO_INVALIDATED';

-- Add column defaultVehicleId to TrainingUser
ALTER TABLE "TrainingUser" ADD COLUMN IF NOT EXISTS "defaultVehicleId" TEXT;

-- Add column vehicleId to TrainingRoute
ALTER TABLE "TrainingRoute" ADD COLUMN IF NOT EXISTS "vehicleId" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "TrainingUser_defaultVehicleId_idx" ON "TrainingUser"("defaultVehicleId");
CREATE INDEX IF NOT EXISTS "TrainingRoute_vehicleId_idx" ON "TrainingRoute"("vehicleId");

-- AddForeignKey
ALTER TABLE "TrainingUser" DROP CONSTRAINT IF EXISTS "TrainingUser_defaultVehicleId_fkey";
ALTER TABLE "TrainingUser" ADD CONSTRAINT "TrainingUser_defaultVehicleId_fkey" 
    FOREIGN KEY ("defaultVehicleId") REFERENCES "Vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "TrainingRoute" DROP CONSTRAINT IF EXISTS "TrainingRoute_vehicleId_fkey";
ALTER TABLE "TrainingRoute" ADD CONSTRAINT "TrainingRoute_vehicleId_fkey" 
    FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;
