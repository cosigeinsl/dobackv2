-- AlterEnum
ALTER TYPE "TrainingAuditAction" ADD VALUE 'SESSION_EVALUATION_OVERRIDDEN';

-- DropIndex
DROP INDEX "session_evaluations_trainingSessionId_key";

-- CreateTable
CREATE TABLE "training_evaluation_rules" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "routeId" TEXT,
    "version" INTEGER NOT NULL,
    "effectiveDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiryDate" TIMESTAMP(3),
    "deprecated" BOOLEAN NOT NULL DEFAULT false,
    "maxStabilityLeve" INTEGER NOT NULL DEFAULT 10,
    "maxStabilityModerada" INTEGER NOT NULL DEFAULT 3,
    "maxStabilityGrave" INTEGER NOT NULL DEFAULT 1,
    "maxSpeedLeveSeconds" INTEGER NOT NULL DEFAULT 60,
    "maxSpeedModeradaSeconds" INTEGER NOT NULL DEFAULT 30,
    "maxSpeedGraveSeconds" INTEGER NOT NULL DEFAULT 10,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "training_evaluation_rules_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "training_evaluation_rules_organizationId_routeId_version_key" ON "training_evaluation_rules"("organizationId", "routeId", "version");

-- CreateIndex
CREATE INDEX "session_evaluations_trainingSessionId_idx" ON "session_evaluations"("trainingSessionId");

-- AddForeignKey
ALTER TABLE "training_evaluation_rules" ADD CONSTRAINT "training_evaluation_rules_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_evaluation_rules" ADD CONSTRAINT "training_evaluation_rules_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "TrainingRoute"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_evaluation_rules" ADD CONSTRAINT "training_evaluation_rules_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "TrainingUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

