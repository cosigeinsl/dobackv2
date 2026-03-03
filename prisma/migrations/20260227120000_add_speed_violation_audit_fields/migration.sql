-- AlterTable: add audit fields for speed limit resolution (plan: Speed Limit Auditable System)
ALTER TABLE "speed_violations" ADD COLUMN "limitSource" VARCHAR(20);
ALTER TABLE "speed_violations" ADD COLUMN "edgeId" TEXT;
ALTER TABLE "speed_violations" ADD COLUMN "ruleApplied" TEXT;
ALTER TABLE "speed_violations" ADD COLUMN "rawOsmTags" JSONB;
ALTER TABLE "speed_violations" ADD COLUMN "valhallaSnippet" JSONB;
ALTER TABLE "speed_violations" ADD COLUMN "limitResolutionMs" INTEGER;
ALTER TABLE "speed_violations" ADD COLUMN "analysisVersion" VARCHAR(20);
