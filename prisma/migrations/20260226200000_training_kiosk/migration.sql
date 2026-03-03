-- CreateTable
CREATE TABLE "TrainingKiosk" (
    "id" TEXT NOT NULL,
    "kioskCode" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "lastSeenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TrainingKiosk_pkey" PRIMARY KEY ("id")
);

-- Add enum values to TrainingAuditAction
ALTER TYPE "TrainingAuditAction" ADD VALUE 'KIOSK_REPAIRED';
ALTER TYPE "TrainingAuditAction" ADD VALUE 'MANUAL_UPLOAD_USED';
ALTER TYPE "TrainingAuditAction" ADD VALUE 'AMBIGUOUS_MATCH';

-- AddColumn
ALTER TABLE "Session" ADD COLUMN "trainingKioskCode" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "TrainingKiosk_kioskCode_key" ON "TrainingKiosk"("kioskCode");

-- CreateIndex
CREATE INDEX "TrainingKiosk_organizationId_idx" ON "TrainingKiosk"("organizationId");

-- AddForeignKey
ALTER TABLE "TrainingKiosk" ADD CONSTRAINT "TrainingKiosk_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingKiosk" ADD CONSTRAINT "TrainingKiosk_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
