-- ================================================================
-- MIGRACIÓN: Añadir Tablas de Alertas y Reportes Programados
-- Fecha: 22 octubre 2025
-- Objetivo: Crear modelos MissingFileAlert y ScheduledReport
-- ================================================================

-- ================================================================
-- PASO 1: Crear enums necesarios
-- ================================================================

-- Enum AlertStatus
CREATE TYPE "AlertStatus" AS ENUM ('PENDING', 'NOTIFIED', 'ACKNOWLEDGED', 'RESOLVED', 'IGNORED');

-- Enum AlertSeverity
CREATE TYPE "AlertSeverity" AS ENUM ('INFO', 'WARNING', 'ERROR', 'CRITICAL');

-- Enum ReportFrequency (si no existe ya de ReportSchedule)
CREATE TYPE "ReportFrequency" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY', 'CUSTOM');

-- ================================================================
-- PASO 2: Crear tabla MissingFileAlert
-- ================================================================

CREATE TABLE "MissingFileAlert" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
  "organizationId" TEXT NOT NULL,
  "vehicleId" TEXT NOT NULL,
  "date" TIMESTAMP(3) NOT NULL,
  
  -- Archivos
  "expectedFiles" TEXT[] NOT NULL DEFAULT ARRAY['CAN', 'ESTABILIDAD', 'GPS', 'ROTATIVO']::TEXT[],
  "missingFiles" TEXT[] NOT NULL,
  "uploadedFiles" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  
  -- Estado
  "status" "AlertStatus" NOT NULL DEFAULT 'PENDING',
  "severity" "AlertSeverity" NOT NULL,
  
  -- Notificación
  "notifiedAt" TIMESTAMP(3),
  "notifiedUsers" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  
  -- Resolución
  "resolvedAt" TIMESTAMP(3),
  "resolvedBy" TEXT,
  "resolutionNotes" TEXT,
  
  -- Auditoría
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  
  CONSTRAINT "MissingFileAlert_pkey" PRIMARY KEY ("id")
);

-- ================================================================
-- PASO 3: Crear tabla ScheduledReport
-- ================================================================

CREATE TABLE "ScheduledReport" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
  "userId" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  
  -- Configuración de programación
  "frequency" "ReportFrequency" NOT NULL,
  "dayOfWeek" INTEGER,
  "dayOfMonth" INTEGER,
  "timeOfDay" TEXT NOT NULL,
  "timezone" TEXT NOT NULL DEFAULT 'Europe/Madrid',
  
  -- Configuración de reporte
  "filters" JSONB NOT NULL,
  "reportType" "ReportType" NOT NULL,
  "format" "ReportFormat" NOT NULL,
  
  -- Destinatarios
  "recipients" TEXT[] NOT NULL,
  
  -- Estado
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "lastRunAt" TIMESTAMP(3),
  "nextRunAt" TIMESTAMP(3) NOT NULL,
  "lastStatus" TEXT,
  "lastError" TEXT,
  
  -- Auditoría
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "createdBy" TEXT NOT NULL,
  
  CONSTRAINT "ScheduledReport_pkey" PRIMARY KEY ("id")
);

-- ================================================================
-- PASO 4: Crear Foreign Keys
-- ================================================================

-- MissingFileAlert
ALTER TABLE "MissingFileAlert" 
  ADD CONSTRAINT "MissingFileAlert_organizationId_fkey" 
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MissingFileAlert" 
  ADD CONSTRAINT "MissingFileAlert_vehicleId_fkey" 
  FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MissingFileAlert" 
  ADD CONSTRAINT "MissingFileAlert_resolvedBy_fkey" 
  FOREIGN KEY ("resolvedBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ScheduledReport
ALTER TABLE "ScheduledReport" 
  ADD CONSTRAINT "ScheduledReport_userId_fkey" 
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ScheduledReport" 
  ADD CONSTRAINT "ScheduledReport_organizationId_fkey" 
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ScheduledReport" 
  ADD CONSTRAINT "ScheduledReport_createdBy_fkey" 
  FOREIGN KEY ("createdBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ================================================================
-- PASO 5: Crear índices
-- ================================================================

-- MissingFileAlert
CREATE UNIQUE INDEX "MissingFileAlert_organizationId_vehicleId_date_key" 
  ON "MissingFileAlert"("organizationId", "vehicleId", "date");

CREATE INDEX "MissingFileAlert_organizationId_date_status_idx" 
  ON "MissingFileAlert"("organizationId", "date", "status");

CREATE INDEX "MissingFileAlert_vehicleId_date_idx" 
  ON "MissingFileAlert"("vehicleId", "date");

CREATE INDEX "MissingFileAlert_status_idx" 
  ON "MissingFileAlert"("status");

-- ScheduledReport
CREATE INDEX "ScheduledReport_organizationId_isActive_idx" 
  ON "ScheduledReport"("organizationId", "isActive");

CREATE INDEX "ScheduledReport_nextRunAt_idx" 
  ON "ScheduledReport"("nextRunAt");

CREATE INDEX "ScheduledReport_isActive_nextRunAt_idx" 
  ON "ScheduledReport"("isActive", "nextRunAt");

-- ================================================================
-- PASO 6: Triggers para updatedAt
-- ================================================================

-- Trigger para MissingFileAlert
CREATE OR REPLACE FUNCTION update_missing_file_alert_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW."updatedAt" = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_missing_file_alert_updated_at
  BEFORE UPDATE ON "MissingFileAlert"
  FOR EACH ROW
  EXECUTE FUNCTION update_missing_file_alert_updated_at();

-- Trigger para ScheduledReport
CREATE OR REPLACE FUNCTION update_scheduled_report_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW."updatedAt" = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_scheduled_report_updated_at
  BEFORE UPDATE ON "ScheduledReport"
  FOR EACH ROW
  EXECUTE FUNCTION update_scheduled_report_updated_at();

-- ================================================================
-- PASO 7: Validación
-- ================================================================

-- Verificar tablas creadas
SELECT 
  table_name,
  (SELECT COUNT(*) FROM information_schema.columns WHERE table_name = t.table_name) as num_columns
FROM information_schema.tables t
WHERE table_schema = 'public'
  AND table_name IN ('MissingFileAlert', 'ScheduledReport')
ORDER BY table_name;

-- Verificar enums creados
SELECT 
  typname as enum_name,
  array_agg(enumlabel ORDER BY enumsortorder) as values
FROM pg_type t
JOIN pg_enum e ON t.oid = e.enumtypid
WHERE typname IN ('AlertStatus', 'AlertSeverity', 'ReportFrequency')
GROUP BY typname
ORDER BY typname;

-- Verificar índices creados
SELECT 
  schemaname,
  tablename,
  indexname
FROM pg_indexes
WHERE tablename IN ('MissingFileAlert', 'ScheduledReport')
ORDER BY tablename, indexname;

-- ================================================================
-- FIN DE LA MIGRACIÓN
-- ================================================================

DO $$
BEGIN
  RAISE NOTICE '✅ Migración completada con éxito';
  RAISE NOTICE 'Tablas creadas: MissingFileAlert, ScheduledReport';
  RAISE NOTICE 'Enums creados: AlertStatus, AlertSeverity, ReportFrequency';
  RAISE NOTICE 'Índices optimizados creados';
END $$;

