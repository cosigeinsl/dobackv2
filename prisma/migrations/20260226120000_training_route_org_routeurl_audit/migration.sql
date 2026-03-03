-- TrainingRoute: add organizationId and routeUrl
-- First add organizationId as nullable, backfill from first Formación/Demo org, then make required
ALTER TABLE "TrainingRoute" ADD COLUMN IF NOT EXISTS "organizationId" TEXT;
ALTER TABLE "TrainingRoute" ADD COLUMN IF NOT EXISTS "routeUrl" TEXT;

-- Backfill organizationId for existing routes (use first org with formacion or demo)
UPDATE "TrainingRoute" SET "organizationId" = (SELECT id FROM "Organization" WHERE "apiKey" IN ('formacion-key', 'demo-org-key') LIMIT 1)
WHERE "organizationId" IS NULL;

-- Make organizationId required
ALTER TABLE "TrainingRoute" ALTER COLUMN "organizationId" SET NOT NULL;

-- Drop old unique on code, add compound unique
ALTER TABLE "TrainingRoute" DROP CONSTRAINT IF EXISTS "TrainingRoute_code_key";
CREATE UNIQUE INDEX IF NOT EXISTS "TrainingRoute_organizationId_code_key" ON "TrainingRoute"("organizationId", "code");

-- Add FK to Organization
ALTER TABLE "TrainingRoute" ADD CONSTRAINT "TrainingRoute_organizationId_fkey" 
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Index for organizationId
CREATE INDEX IF NOT EXISTS "TrainingRoute_organizationId_idx" ON "TrainingRoute"("organizationId");
