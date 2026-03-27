-- AlterEnum: idempotent (migration 20260327130000 may have already added this value)
ALTER TYPE "TrainingAuditAction" ADD VALUE IF NOT EXISTS 'UPLOAD_DUPLICATE';

-- DropIndex: idempotent
DROP INDEX IF EXISTS "TrainingKiosk_kioskCode_key";
DROP INDEX IF EXISTS "TrainingKiosk_organizationId_idx";

-- CreateTable: idempotent (migration 20260327130000 may have already created this table)
CREATE TABLE IF NOT EXISTS "training_upload_logs" (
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

-- CreateIndex: idempotent
CREATE INDEX IF NOT EXISTS "training_upload_logs_sessionId_idx" ON "training_upload_logs"("sessionId");
CREATE UNIQUE INDEX IF NOT EXISTS "training_upload_logs_sessionId_fileHash_key" ON "training_upload_logs"("sessionId", "fileHash");
CREATE UNIQUE INDEX IF NOT EXISTS "TrainingKiosk_organizationId_kioskCode_key" ON "TrainingKiosk"("organizationId", "kioskCode");
CREATE INDEX IF NOT EXISTS "training_sessions_studentId_idx" ON "training_sessions"("studentId");
CREATE INDEX IF NOT EXISTS "training_sessions_organizationId_studentId_idx" ON "training_sessions"("organizationId", "studentId");
CREATE INDEX IF NOT EXISTS "training_sessions_organizationId_routeId_idx" ON "training_sessions"("organizationId", "routeId");
CREATE INDEX IF NOT EXISTS "training_sessions_organizationId_status_idx" ON "training_sessions"("organizationId", "status");

-- AddForeignKey: idempotent
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'training_upload_logs_sessionId_fkey'
  ) THEN
    ALTER TABLE "training_upload_logs" ADD CONSTRAINT "training_upload_logs_sessionId_fkey"
      FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'training_upload_logs_organizationId_fkey'
  ) THEN
    ALTER TABLE "training_upload_logs" ADD CONSTRAINT "training_upload_logs_organizationId_fkey"
      FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'training_upload_logs_uploadedBy_fkey'
  ) THEN
    ALTER TABLE "training_upload_logs" ADD CONSTRAINT "training_upload_logs_uploadedBy_fkey"
      FOREIGN KEY ("uploadedBy") REFERENCES "TrainingUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
