-- AlterTable: Añadir campos para episodios y auditoría (docs/speed-limits-policy.md)
ALTER TABLE "speed_violations" ADD COLUMN "reviewStatus" TEXT;
ALTER TABLE "speed_violations" ADD COLUMN "confidenceScore" DOUBLE PRECISION;
ALTER TABLE "speed_violations" ADD COLUMN "segmentId" TEXT;
ALTER TABLE "speed_violations" ADD COLUMN "startTime" TIMESTAMPTZ(6);
ALTER TABLE "speed_violations" ADD COLUMN "endTime" TIMESTAMPTZ(6);
