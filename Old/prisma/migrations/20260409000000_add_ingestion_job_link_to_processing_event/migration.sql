-- AlterTable: Add ingestionJobId FK to ProcessingEvent for full pipeline trail
ALTER TABLE "ProcessingEvent" ADD COLUMN "ingestionJobId" TEXT;

-- CreateIndex
CREATE INDEX "ProcessingEvent_ingestionJobId_idx" ON "ProcessingEvent"("ingestionJobId");

-- AddForeignKey
ALTER TABLE "ProcessingEvent" ADD CONSTRAINT "ProcessingEvent_ingestionJobId_fkey" FOREIGN KEY ("ingestionJobId") REFERENCES "IngestionJob"("id") ON DELETE SET NULL ON UPDATE CASCADE;
