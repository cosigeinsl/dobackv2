-- AlterEnum
ALTER TYPE "TrainingAuditAction" ADD VALUE 'UPLOAD_DUPLICATE';

-- CreateTable
CREATE TABLE "training_upload_logs" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "fileHash" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileType" TEXT NOT NULL,
    "uploadedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "training_upload_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "training_upload_logs_sessionId_fileHash_key" ON "training_upload_logs"("sessionId", "fileHash");

-- CreateIndex
CREATE INDEX "training_upload_logs_sessionId_idx" ON "training_upload_logs"("sessionId");

-- AddForeignKey
ALTER TABLE "training_upload_logs" ADD CONSTRAINT "training_upload_logs_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_upload_logs" ADD CONSTRAINT "training_upload_logs_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_upload_logs" ADD CONSTRAINT "training_upload_logs_uploadedBy_fkey" FOREIGN KEY ("uploadedBy") REFERENCES "TrainingUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
