-- AlterTable
ALTER TABLE "TrainingRoute" ADD COLUMN IF NOT EXISTS "geometry" JSONB;
ALTER TABLE "TrainingRoute" ADD COLUMN IF NOT EXISTS "kmzFileKey" TEXT;
