-- AlterTable: Add ingestionJobId FK to ArchivoSubido
ALTER TABLE "ArchivoSubido" ADD COLUMN "ingestionJobId" TEXT;

-- CreateIndex
CREATE INDEX "ArchivoSubido_ingestionJobId_idx" ON "ArchivoSubido"("ingestionJobId");

-- AddForeignKey
ALTER TABLE "ArchivoSubido" ADD CONSTRAINT "ArchivoSubido_ingestionJobId_fkey" FOREIGN KEY ("ingestionJobId") REFERENCES "IngestionJob"("id") ON DELETE SET NULL ON UPDATE CASCADE;
