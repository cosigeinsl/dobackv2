-- MIGRACIÓN V2: Agregar Claves Operacionales, Métricas de Calidad y ENUMS
-- Fecha: 2025-10-10
-- Descripción: Versión corregida con enums, constraints y correcciones de API TomTom

-- =====================================================
-- 1. CREAR ENUMS
-- =====================================================
CREATE TYPE "EventSeverity" AS ENUM ('GRAVE', 'MODERADA', 'LEVE');
CREATE TYPE "OperationalKeyType" AS ENUM ('TALLER', 'PARQUE', 'EMERGENCIA', 'INCENDIO', 'REGRESO');

-- =====================================================
-- 2. MEJORAR TABLA: ArchivoSubido
-- =====================================================
ALTER TABLE "ArchivoSubido" ADD COLUMN IF NOT EXISTS "lineasTotales" INTEGER DEFAULT 0;
ALTER TABLE "ArchivoSubido" ADD COLUMN IF NOT EXISTS "lineasValidas" INTEGER DEFAULT 0;
ALTER TABLE "ArchivoSubido" ADD COLUMN IF NOT EXISTS "lineasInvalidas" INTEGER DEFAULT 0;
ALTER TABLE "ArchivoSubido" ADD COLUMN IF NOT EXISTS "porcentajeValido" DOUBLE PRECISION DEFAULT 0.0;
ALTER TABLE "ArchivoSubido" ADD COLUMN IF NOT EXISTS "problemasDetectados" JSONB DEFAULT '[]'::jsonb;

-- Constraints de validación
ALTER TABLE "ArchivoSubido" ADD CONSTRAINT "check_archivos_porcentaje" 
  CHECK ("porcentajeValido" >= 0 AND "porcentajeValido" <= 100);

COMMENT ON COLUMN "ArchivoSubido"."porcentajeValido" IS 'Porcentaje de líneas válidas (0-100)';

-- =====================================================
-- 3. MEJORAR TABLA: stability_events
-- =====================================================
ALTER TABLE "stability_events" ADD COLUMN IF NOT EXISTS "severity" "EventSeverity" DEFAULT 'LEVE';
ALTER TABLE "stability_events" ADD COLUMN IF NOT EXISTS "keyType" INTEGER;
ALTER TABLE "stability_events" ADD COLUMN IF NOT EXISTS "interpolatedGPS" BOOLEAN DEFAULT false;

COMMENT ON COLUMN "stability_events"."severity" IS 'Severidad basada en SI: GRAVE (<0.20), MODERADA (0.20-0.35), LEVE (0.35-0.50)';
COMMENT ON COLUMN "stability_events"."keyType" IS 'Clave operacional activa: 0=Taller, 1=Parque, 2=Emergencia, 3=Incendio, 5=Regreso';

-- Índices para severity
CREATE INDEX IF NOT EXISTS "idx_stability_events_severity_time" 
  ON "stability_events"("severity", "timestamp" DESC);

-- =====================================================
-- 4. CREAR TABLA: OperationalKey
-- =====================================================
CREATE TABLE IF NOT EXISTS "OperationalKey" (
  "id" TEXT PRIMARY KEY DEFAULT (gen_random_uuid())::text,
  "sessionId" TEXT NOT NULL,
  "keyType" INTEGER NOT NULL,
  "keyTypeName" "OperationalKeyType",
  "startTime" TIMESTAMPTZ(6) NOT NULL,
  "endTime" TIMESTAMPTZ(6),
  "duration" INTEGER,
  "startLat" DOUBLE PRECISION,
  "startLon" DOUBLE PRECISION,
  "endLat" DOUBLE PRECISION,
  "endLon" DOUBLE PRECISION,
  "rotativoState" BOOLEAN,
  "geofenceId" TEXT,
  "geofenceName" TEXT,
  "details" JSONB,
  "createdAt" TIMESTAMPTZ(6) DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ(6) DEFAULT NOW(),
  
  CONSTRAINT "fk_operational_key_session" FOREIGN KEY ("sessionId") 
    REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    
  -- Constraints de validación
  CONSTRAINT "check_key_type_valid" 
    CHECK ("keyType" IN (0, 1, 2, 3, 5)),
    
  CONSTRAINT "check_coords_lat" 
    CHECK ("startLat" IS NULL OR ("startLat" >= -90 AND "startLat" <= 90)),
    
  CONSTRAINT "check_coords_lon" 
    CHECK ("startLon" IS NULL OR ("startLon" >= -180 AND "startLon" <= 180)),
    
  CONSTRAINT "check_duration_positive" 
    CHECK ("duration" IS NULL OR "duration" >= 0)
);

-- Índices
CREATE INDEX IF NOT EXISTS "idx_operational_key_session_type" 
  ON "OperationalKey"("sessionId", "keyType");
  
CREATE INDEX IF NOT EXISTS "idx_operational_key_time" 
  ON "OperationalKey"("startTime" DESC);

-- =====================================================
-- 5. CREAR TABLA: DataQualityMetrics
-- =====================================================
CREATE TABLE IF NOT EXISTS "DataQualityMetrics" (
  "id" TEXT PRIMARY KEY DEFAULT (gen_random_uuid())::text,
  "sessionId" TEXT UNIQUE NOT NULL,
  "gpsTotal" INTEGER NOT NULL DEFAULT 0,
  "gpsValidas" INTEGER NOT NULL DEFAULT 0,
  "gpsSinSenal" INTEGER NOT NULL DEFAULT 0,
  "gpsInterpoladas" INTEGER NOT NULL DEFAULT 0,
  "porcentajeGPSValido" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
  "estabilidadTotal" INTEGER NOT NULL DEFAULT 0,
  "estabilidadValidas" INTEGER NOT NULL DEFAULT 0,
  "rotativoTotal" INTEGER NOT NULL DEFAULT 0,
  "rotativoValidas" INTEGER NOT NULL DEFAULT 0,
  "problemas" JSONB DEFAULT '[]'::jsonb,
  "createdAt" TIMESTAMPTZ(6) DEFAULT NOW(),
  
  CONSTRAINT "fk_data_quality_session" FOREIGN KEY ("sessionId") 
    REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    
  -- Constraints de validación
  CONSTRAINT "check_quality_percentage" 
    CHECK ("porcentajeGPSValido" >= 0 AND "porcentajeGPSValido" <= 100),
    
  CONSTRAINT "check_quality_counts" 
    CHECK ("gpsValidas" + "gpsSinSenal" <= "gpsTotal")
);

-- Índices
CREATE INDEX IF NOT EXISTS "idx_data_quality_session" 
  ON "DataQualityMetrics"("sessionId");
  
CREATE INDEX IF NOT EXISTS "idx_data_quality_percentage" 
  ON "DataQualityMetrics"("porcentajeGPSValido" DESC);

-- =====================================================
-- 6. ÍNDICES PARCIALES (SQL Raw - no soportados directamente por Prisma)
-- =====================================================

-- GPS con fix válido (solo puntos confiables)
CREATE INDEX IF NOT EXISTS "idx_gps_valid_fix" 
  ON "GpsMeasurement"("sessionId", "timestamp") 
  WHERE "fix" = '1';

-- Estabilidad con SI bajo (eventos potenciales)
CREATE INDEX IF NOT EXISTS "idx_stability_low_si" 
  ON "StabilityMeasurement"("sessionId", "si", "timestamp") 
  WHERE "si" < 0.50;

-- Eventos graves/moderados (queries frecuentes)
CREATE INDEX IF NOT EXISTS "idx_events_critical" 
  ON "stability_events"("session_id", "timestamp" DESC) 
  WHERE "severity" IN ('GRAVE', 'MODERADA');

-- =====================================================
-- 7. ÍNDICES COMPLETOS ADICIONALES
-- =====================================================

-- Sesiones por vehículo y fecha (queries frecuentes del dashboard)
CREATE INDEX IF NOT EXISTS "idx_session_vehicle_date" 
  ON "Session"("vehicleId", "startTime" DESC);

-- Rotativo por estado y tiempo (para correlación)
CREATE INDEX IF NOT EXISTS "idx_rotativo_state_time" 
  ON "RotativoMeasurement"("sessionId", "state", "timestamp");

-- =====================================================
-- 8. TRIGGERS AUTOMÁTICOS
-- =====================================================

-- Trigger para calcular duración de OperationalKey
CREATE OR REPLACE FUNCTION update_operational_key_duration()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW."endTime" IS NOT NULL AND NEW."startTime" IS NOT NULL THEN
    NEW."duration" = EXTRACT(EPOCH FROM (NEW."endTime" - NEW."startTime"))::INTEGER;
    NEW."updatedAt" = NOW();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_operational_key_duration ON "OperationalKey";
CREATE TRIGGER trigger_update_operational_key_duration
  BEFORE INSERT OR UPDATE ON "OperationalKey"
  FOR EACH ROW
  WHEN (NEW."endTime" IS NOT NULL)
  EXECUTE FUNCTION update_operational_key_duration();

-- Trigger para mapear keyType a keyTypeName
CREATE OR REPLACE FUNCTION update_operational_key_type_name()
RETURNS TRIGGER AS $$
BEGIN
  NEW."keyTypeName" = CASE NEW."keyType"
    WHEN 0 THEN 'TALLER'::OperationalKeyType
    WHEN 1 THEN 'PARQUE'::OperationalKeyType
    WHEN 2 THEN 'EMERGENCIA'::OperationalKeyType
    WHEN 3 THEN 'INCENDIO'::OperationalKeyType
    WHEN 5 THEN 'REGRESO'::OperationalKeyType
    ELSE NULL
  END;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_operational_key_type_name ON "OperationalKey";
CREATE TRIGGER trigger_update_operational_key_type_name
  BEFORE INSERT OR UPDATE ON "OperationalKey"
  FOR EACH ROW
  EXECUTE FUNCTION update_operational_key_type_name();

-- =====================================================
-- 9. VERIFICACIÓN
-- =====================================================
DO $$
BEGIN
  RAISE NOTICE '✅ Migración V2 completada:';
  RAISE NOTICE '  - Enums creados: EventSeverity, OperationalKeyType';
  RAISE NOTICE '  - ArchivoSubido mejorado con validación de calidad';
  RAISE NOTICE '  - StabilityEvent con severity enum y keyType';
  RAISE NOTICE '  - Tabla OperationalKey con constraints y mapeo automático';
  RAISE NOTICE '  - Tabla DataQualityMetrics con validaciones';
  RAISE NOTICE '  - Índices parciales y completos optimizados';
  RAISE NOTICE '  - Triggers automáticos para duración y mapeo de tipos';
END $$;

