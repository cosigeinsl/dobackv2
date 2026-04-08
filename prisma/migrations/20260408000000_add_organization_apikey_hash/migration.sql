-- AlterTable: add apiKeyHash and apiKeyPrefix to Organization
-- These columns were added via db push in development but never had a migration.
-- In production they were added manually via ALTER TABLE on 2026-04-08.

ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "apiKeyHash" TEXT;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "apiKeyPrefix" TEXT;

-- Create unique index on apiKeyHash (matches schema.prisma @unique)
CREATE UNIQUE INDEX IF NOT EXISTS "Organization_apiKeyHash_key" ON "Organization"("apiKeyHash");

-- CreateTable: PipelineStep (granular per-phase tracking for ProcessingEvent)
CREATE TABLE IF NOT EXISTS "PipelineStep" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "processingEventId" TEXT NOT NULL,
    "phase" TEXT NOT NULL,
    "status" "ProcessingStatus" NOT NULL,
    "durationMs" INTEGER,
    "dataPoints" INTEGER,
    "metadata" JSONB,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "PipelineStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable: ExpectedVsActualComparison
CREATE TABLE IF NOT EXISTS "ExpectedVsActualComparison" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "vehicleId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "expectedFiles" JSONB NOT NULL,
    "actualFiles" JSONB NOT NULL,
    "sessionId" TEXT,
    "matchStatus" TEXT NOT NULL,
    "missingTypes" TEXT[],
    "extraTypes" TEXT[],
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExpectedVsActualComparison_pkey" PRIMARY KEY ("id")
);

-- Indexes for PipelineStep
CREATE INDEX IF NOT EXISTS "PipelineStep_processingEventId_startedAt_idx" ON "PipelineStep"("processingEventId", "startedAt");
CREATE INDEX IF NOT EXISTS "PipelineStep_phase_status_idx" ON "PipelineStep"("phase", "status");

-- Indexes for ExpectedVsActualComparison
CREATE UNIQUE INDEX IF NOT EXISTS "ExpectedVsActualComparison_vehicleId_date_key" ON "ExpectedVsActualComparison"("vehicleId", "date");
CREATE INDEX IF NOT EXISTS "ExpectedVsActualComparison_organizationId_date_idx" ON "ExpectedVsActualComparison"("organizationId", "date");
CREATE INDEX IF NOT EXISTS "ExpectedVsActualComparison_matchStatus_date_idx" ON "ExpectedVsActualComparison"("matchStatus", "date");

-- Foreign keys for PipelineStep
ALTER TABLE "PipelineStep" DROP CONSTRAINT IF EXISTS "PipelineStep_processingEventId_fkey";
ALTER TABLE "PipelineStep" ADD CONSTRAINT "PipelineStep_processingEventId_fkey" FOREIGN KEY ("processingEventId") REFERENCES "ProcessingEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Foreign keys for ExpectedVsActualComparison
ALTER TABLE "ExpectedVsActualComparison" DROP CONSTRAINT IF EXISTS "ExpectedVsActualComparison_organizationId_fkey";
ALTER TABLE "ExpectedVsActualComparison" ADD CONSTRAINT "ExpectedVsActualComparison_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ExpectedVsActualComparison" DROP CONSTRAINT IF EXISTS "ExpectedVsActualComparison_vehicleId_fkey";
ALTER TABLE "ExpectedVsActualComparison" ADD CONSTRAINT "ExpectedVsActualComparison_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ExpectedVsActualComparison" DROP CONSTRAINT IF EXISTS "ExpectedVsActualComparison_sessionId_fkey";
ALTER TABLE "ExpectedVsActualComparison" ADD CONSTRAINT "ExpectedVsActualComparison_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE SET NULL ON UPDATE CASCADE;
