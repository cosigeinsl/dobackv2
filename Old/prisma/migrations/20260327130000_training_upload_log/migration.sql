-- AlterEnum: idempotent
ALTER TYPE "TrainingAuditAction" ADD VALUE IF NOT EXISTS 'UPLOAD_DUPLICATE';

-- CreateTable: idempotent
CREATE TABLE IF NOT EXISTS "training_upload_logs" (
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

-- CreateIndex: idempotent
CREATE UNIQUE INDEX IF NOT EXISTS "training_upload_logs_sessionId_fileHash_key" ON "training_upload_logs"("sessionId", "fileHash");
CREATE INDEX IF NOT EXISTS "training_upload_logs_sessionId_idx" ON "training_upload_logs"("sessionId");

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
