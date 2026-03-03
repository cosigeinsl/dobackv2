-- Add organizationId to TrainingAuditLog (nullable for edge cases like RFID_LOGIN_FAIL)
ALTER TABLE "TrainingAuditLog" ADD COLUMN IF NOT EXISTS "organizationId" TEXT;

-- Backfill from actor (for existing rows)
UPDATE "TrainingAuditLog" tal
SET "organizationId" = tu."organizationId"
FROM "TrainingUser" tu
WHERE tal."actorTrainingUserId" = tu.id AND tal."organizationId" IS NULL;

-- Backfill from session
UPDATE "TrainingAuditLog" tal
SET "organizationId" = s."organizationId"
FROM "Session" s
WHERE tal."sessionId" = s.id AND tal."organizationId" IS NULL;

-- Add FK and index (only if column was added)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'TrainingAuditLog_organizationId_fkey'
  ) THEN
    ALTER TABLE "TrainingAuditLog" ADD CONSTRAINT "TrainingAuditLog_organizationId_fkey"
      FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "TrainingAuditLog_organizationId_idx" ON "TrainingAuditLog"("organizationId");

-- TrainingExamConfig: add unique (org, route) - may fail if duplicates exist
CREATE UNIQUE INDEX IF NOT EXISTS "TrainingExamConfig_organizationId_trainingRouteId_key"
  ON "TrainingExamConfig"("organizationId", "trainingRouteId");

-- Add updatedAt to TrainingUser, TrainingRoute, TrainingRfidCard
ALTER TABLE "TrainingUser" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "TrainingRoute" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "TrainingRfidCard" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
