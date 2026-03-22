-- CreateTable
CREATE TABLE "TrainingExamConfig" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "trainingRouteId" TEXT,
    "maxStabilityLeve" INTEGER NOT NULL DEFAULT 10,
    "maxStabilityModerada" INTEGER NOT NULL DEFAULT 3,
    "maxStabilityGrave" INTEGER NOT NULL DEFAULT 1,
    "maxSpeedLeveSeconds" INTEGER NOT NULL DEFAULT 60,
    "maxSpeedModeradaSeconds" INTEGER NOT NULL DEFAULT 30,
    "maxSpeedGraveSeconds" INTEGER NOT NULL DEFAULT 10,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TrainingExamConfig_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TrainingExamConfig_organizationId_idx" ON "TrainingExamConfig"("organizationId");

-- CreateIndex
CREATE INDEX "TrainingExamConfig_trainingRouteId_idx" ON "TrainingExamConfig"("trainingRouteId");

-- AddForeignKey
ALTER TABLE "TrainingExamConfig" ADD CONSTRAINT "TrainingExamConfig_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingExamConfig" ADD CONSTRAINT "TrainingExamConfig_trainingRouteId_fkey" FOREIGN KEY ("trainingRouteId") REFERENCES "TrainingRoute"("id") ON DELETE CASCADE ON UPDATE CASCADE;
