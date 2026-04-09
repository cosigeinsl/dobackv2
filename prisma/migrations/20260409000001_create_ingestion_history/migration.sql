-- CreateTable: IngestionHistory — operational log for ingestion pipeline actions
CREATE TABLE "IngestionHistory" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "organizationId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "operationType" TEXT NOT NULL,
    "status" "ProcessingStatus" NOT NULL,
    "filesProcessed" JSONB,
    "sessionsCreated" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "errors" JSONB,
    "metadata" JSONB,
    "processingTime" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IngestionHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "IngestionHistory_organizationId_date_idx" ON "IngestionHistory"("organizationId", "date");
CREATE INDEX "IngestionHistory_vehicleId_date_idx" ON "IngestionHistory"("vehicleId", "date");
CREATE INDEX "IngestionHistory_operationType_createdAt_idx" ON "IngestionHistory"("operationType", "createdAt");

-- AddForeignKey
ALTER TABLE "IngestionHistory" ADD CONSTRAINT "IngestionHistory_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "IngestionHistory" ADD CONSTRAINT "IngestionHistory_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
