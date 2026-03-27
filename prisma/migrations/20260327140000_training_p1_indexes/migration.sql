-- AlterEnum
ALTER TYPE "TrainingAuditAction" ADD VALUE 'UPLOAD_DUPLICATE';

-- DropIndex
DROP INDEX "TrainingKiosk_kioskCode_key";

-- DropIndex
DROP INDEX "TrainingKiosk_organizationId_idx";

-- CreateTable
CREATE TABLE "training_upload_logs" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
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
CREATE INDEX "training_upload_logs_sessionId_idx" ON "training_upload_logs"("sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "training_upload_logs_sessionId_fileHash_key" ON "training_upload_logs"("sessionId", "fileHash");

-- CreateIndex
CREATE UNIQUE INDEX "TrainingKiosk_organizationId_kioskCode_key" ON "TrainingKiosk"("organizationId", "kioskCode");

-- CreateIndex
CREATE INDEX "training_sessions_studentId_idx" ON "training_sessions"("studentId");

-- CreateIndex
CREATE INDEX "training_sessions_organizationId_studentId_idx" ON "training_sessions"("organizationId", "studentId");

-- CreateIndex
CREATE INDEX "training_sessions_organizationId_routeId_idx" ON "training_sessions"("organizationId", "routeId");

-- CreateIndex
CREATE INDEX "training_sessions_organizationId_status_idx" ON "training_sessions"("organizationId", "status");

-- AddForeignKey
ALTER TABLE "training_upload_logs" ADD CONSTRAINT "training_upload_logs_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_upload_logs" ADD CONSTRAINT "training_upload_logs_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_upload_logs" ADD CONSTRAINT "training_upload_logs_uploadedBy_fkey" FOREIGN KEY ("uploadedBy") REFERENCES "TrainingUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
