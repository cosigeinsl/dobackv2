-- Migración: ScheduledReport, metric_aggregations, metrics
-- Resuelve: relation "public.ScheduledReport" does not exist
--           relation "public.metric_aggregations" does not exist

-- Enum ReportFrequency (si no existe)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ReportFrequency') THEN
    CREATE TYPE "ReportFrequency" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY', 'CUSTOM');
  END IF;
END
$$;

-- Tabla ScheduledReport
CREATE TABLE IF NOT EXISTS "ScheduledReport" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
  "userId" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "frequency" "ReportFrequency" NOT NULL,
  "dayOfWeek" INTEGER,
  "dayOfMonth" INTEGER,
  "timeOfDay" TEXT NOT NULL,
  "timezone" TEXT NOT NULL DEFAULT 'Europe/Madrid',
  "filters" JSONB NOT NULL,
  "reportType" "ReportType" NOT NULL,
  "format" "ReportFormat" NOT NULL,
  "recipients" TEXT[] NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "lastRunAt" TIMESTAMP(3),
  "nextRunAt" TIMESTAMP(3) NOT NULL,
  "lastStatus" TEXT,
  "lastError" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "createdBy" TEXT NOT NULL,

  CONSTRAINT "ScheduledReport_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ScheduledReport_isActive_nextRunAt_idx" ON "ScheduledReport"("isActive", "nextRunAt");
CREATE INDEX IF NOT EXISTS "ScheduledReport_nextRunAt_idx" ON "ScheduledReport"("nextRunAt");
CREATE INDEX IF NOT EXISTS "ScheduledReport_organizationId_isActive_idx" ON "ScheduledReport"("organizationId", "isActive");

-- Constraints solo si no existen (idempotente para recuperar migraciones fallidas)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ScheduledReport_organizationId_fkey') THEN
    ALTER TABLE "ScheduledReport" ADD CONSTRAINT "ScheduledReport_organizationId_fkey"
      FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ScheduledReport_userId_fkey') THEN
    ALTER TABLE "ScheduledReport" ADD CONSTRAINT "ScheduledReport_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ScheduledReport_createdBy_fkey') THEN
    ALTER TABLE "ScheduledReport" ADD CONSTRAINT "ScheduledReport_createdBy_fkey"
      FOREIGN KEY ("createdBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END
$$;

-- Tabla metric_aggregations
CREATE TABLE IF NOT EXISTS "metric_aggregations" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "period" TEXT NOT NULL,
  "p50" DOUBLE PRECISION NOT NULL,
  "p95" DOUBLE PRECISION NOT NULL,
  "p99" DOUBLE PRECISION NOT NULL,
  "avg" DOUBLE PRECISION NOT NULL,
  "min" DOUBLE PRECISION NOT NULL,
  "max" DOUBLE PRECISION NOT NULL,
  "count" INTEGER NOT NULL,
  "timestamp" TIMESTAMP(3) NOT NULL,
  "organizationId" TEXT,

  CONSTRAINT "metric_aggregations_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "metric_aggregations_name_period_timestamp_idx" ON "metric_aggregations"("name", "period", "timestamp");

-- Tabla metrics (por si no existe)
CREATE TABLE IF NOT EXISTS "metrics" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "value" DOUBLE PRECISION NOT NULL,
  "type" TEXT NOT NULL,
  "labels" JSONB,
  "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "organizationId" TEXT,

  CONSTRAINT "metrics_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "metrics_name_timestamp_idx" ON "metrics"("name", "timestamp");
CREATE INDEX IF NOT EXISTS "metrics_organizationId_timestamp_idx" ON "metrics"("organizationId", "timestamp");
