-- MIGRACIÓN: Agregar Claves Operacionales y Métricas de Calidad
-- Fecha: 2025-10-10
-- Descripción: Agrega tablas para claves operacionales (0,1,2,3,5), 
--              métricas de calidad de datos y mejora tablas existentes

-- =====================================================
-- 1. MEJORAR TABLA: ArchivoSubido
-- =====================================================
ALTER TABLE "ArchivoSubido" ADD COLUMN IF NOT EXISTS "lineasTotales" INTEGER DEFAULT 0;
ALTER TABLE "ArchivoSubido" ADD COLUMN IF NOT EXISTS "lineasValidas" INTEGER DEFAULT 0;
ALTER TABLE "ArchivoSubido" ADD COLUMN IF NOT EXISTS "lineasInvalidas" INTEGER DEFAULT 0;
ALTER TABLE "ArchivoSubido" ADD COLUMN IF NOT EXISTS "porcentajeValido" DOUBLE PRECISION DEFAULT 0.0;
ALTER TABLE "ArchivoSubido" ADD COLUMN IF NOT EXISTS "problemasDetectados" JSONB DEFAULT '[]'::jsonb;

COMMENT ON COLUMN "ArchivoSubido"."lineasTotales" IS 'Total de líneas en el archivo';
COMMENT ON COLUMN "ArchivoSubido"."lineasValidas" IS 'Líneas parseadas correctamente';
COMMENT ON COLUMN "ArchivoSubido"."lineasInvalidas" IS 'Líneas descartadas por errores';
COMMENT ON COLUMN "ArchivoSubido"."porcentajeValido" IS 'Porcentaje de líneas válidas (0-100)';
COMMENT ON COLUMN "ArchivoSubido"."problemasDetectados" IS 'Array de problemas: GPS sin señal, timestamps corruptos, etc.';

-- =====================================================
-- 2. MEJORAR TABLA: stability_events
-- =====================================================
ALTER TABLE "stability_events" ADD COLUMN IF NOT EXISTS "severity" VARCHAR(20) DEFAULT 'LEVE';
ALTER TABLE "stability_events" ADD COLUMN IF NOT EXISTS "keyType" INTEGER;
ALTER TABLE "stability_events" ADD COLUMN IF NOT EXISTS "interpolatedGPS" BOOLEAN DEFAULT false;

COMMENT ON COLUMN "stability_events"."severity" IS 'Severidad: CRITICA, ALTA, MODERADA, LEVE';
COMMENT ON COLUMN "stability_events"."keyType" IS 'Clave operacional activa: 0=Taller, 1=Parque, 2=Emergencia, 3=Incendio, 5=Regreso';
COMMENT ON COLUMN "stability_events"."interpolatedGPS" IS 'Indica si las coordenadas GPS fueron interpoladas';

-- Índices para severity
CREATE INDEX IF NOT EXISTS "idx_stability_events_severity" ON "stability_events"("severity", "timestamp" DESC);
CREATE INDEX IF NOT EXISTS "idx_stability_events_key_type" ON "stability_events"("keyType", "timestamp" DESC);

-- =====================================================
-- 3. CREAR TABLA: OperationalKey (Claves Operacionales)
-- =====================================================
CREATE TABLE IF NOT EXISTS "OperationalKey" (
  "id" TEXT PRIMARY KEY DEFAULT (gen_random_uuid())::text,
  "sessionId" TEXT NOT NULL,
  "keyType" INTEGER NOT NULL,
  "startTime" TIMESTAMPTZ(6) NOT NULL,
  "endTime" TIMESTAMPTZ(6),
  "duration" INTEGER,
  "startLat" DOUBLE PRECISION,
  "startLon" DOUBLE PRECISION,
  "endLat" DOUBLE PRECISION,
  "endLon" DOUBLE PRECISION,
  "rotativoState" BOOLEAN,
  "geofenceId" TEXT,
  "details" JSONB,
  "createdAt" TIMESTAMPTZ(6) DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ(6) DEFAULT NOW(),
  
  CONSTRAINT "fk_operational_key_session" FOREIGN KEY ("sessionId") 
    REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

COMMENT ON TABLE "OperationalKey" IS 'Claves operacionales de bomberos: 0=Taller, 1=Parque, 2=Emergencia, 3=Incendio, 5=Regreso';
COMMENT ON COLUMN "OperationalKey"."keyType" IS '0=Taller, 1=Parque, 2=Emergencia, 3=Incendio, 5=Regreso';
COMMENT ON COLUMN "OperationalKey"."duration" IS 'Duración en segundos';
COMMENT ON COLUMN "OperationalKey"."rotativoState" IS 'Estado del rotativo durante esta clave';
COMMENT ON COLUMN "OperationalKey"."geofenceId" IS 'ID de geocerca Radar.com o BD local';

-- Índices para OperationalKey
CREATE INDEX IF NOT EXISTS "idx_operational_key_session" ON "OperationalKey"("sessionId", "keyType");
CREATE INDEX IF NOT EXISTS "idx_operational_key_type" ON "OperationalKey"("keyType", "startTime" DESC);
CREATE INDEX IF NOT EXISTS "idx_operational_key_time" ON "OperationalKey"("startTime" DESC);

-- =====================================================
-- 4. CREAR TABLA: DataQualityMetrics (Calidad de Datos)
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
    REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

COMMENT ON TABLE "DataQualityMetrics" IS 'Métricas de calidad de datos por sesión';
COMMENT ON COLUMN "DataQualityMetrics"."gpsTotal" IS 'Total de líneas GPS en el archivo';
COMMENT ON COLUMN "DataQualityMetrics"."gpsValidas" IS 'Líneas GPS con coordenadas válidas';
COMMENT ON COLUMN "DataQualityMetrics"."gpsSinSenal" IS 'Líneas GPS con "sin datos GPS"';
COMMENT ON COLUMN "DataQualityMetrics"."gpsInterpoladas" IS 'Puntos GPS interpolados';
COMMENT ON COLUMN "DataQualityMetrics"."porcentajeGPSValido" IS 'Porcentaje de GPS válido (0-100)';
COMMENT ON COLUMN "DataQualityMetrics"."problemas" IS 'Array de problemas detectados: timestamps, coordenadas, etc.';

-- Índice para búsquedas de calidad
CREATE INDEX IF NOT EXISTS "idx_data_quality_session" ON "DataQualityMetrics"("sessionId");
CREATE INDEX IF NOT EXISTS "idx_data_quality_percentage" ON "DataQualityMetrics"("porcentajeGPSValido" DESC);

-- =====================================================
-- 5. ÍNDICES OPTIMIZADOS ADICIONALES
-- =====================================================

-- Sesiones por vehículo y fecha (queries frecuentes)
CREATE INDEX IF NOT EXISTS "idx_session_vehicle_date" 
  ON "Session"("vehicleId", "startTime" DESC);

-- GPS con fix válido (solo puntos confiables)
CREATE INDEX IF NOT EXISTS "idx_gps_valid_fix" 
  ON "GpsMeasurement"("sessionId", "timestamp") 
  WHERE "fix" = '1';

-- Estabilidad con SI bajo (eventos potenciales)
CREATE INDEX IF NOT EXISTS "idx_stability_low_si" 
  ON "StabilityMeasurement"("sessionId", "si") 
  WHERE "si" < 0.50;

-- Rotativo por estado y tiempo
CREATE INDEX IF NOT EXISTS "idx_rotativo_state_time" 
  ON "RotativoMeasurement"("sessionId", "state", "timestamp");

-- =====================================================
-- 6. TRIGGERS AUTOMÁTICOS
-- =====================================================

-- Trigger para calcular duración de OperationalKey automáticamente
CREATE OR REPLACE FUNCTION update_operational_key_duration()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW."endTime" IS NOT NULL THEN
    NEW."duration" = EXTRACT(EPOCH FROM (NEW."endTime" - NEW."startTime"))::INTEGER;
    NEW."updatedAt" = NOW();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_operational_key_duration
  BEFORE UPDATE ON "OperationalKey"
  FOR EACH ROW
  WHEN (OLD."endTime" IS DISTINCT FROM NEW."endTime")
  EXECUTE FUNCTION update_operational_key_duration();

-- =====================================================
-- 7. VERIFICACIÓN
-- =====================================================
DO $$
BEGIN
  RAISE NOTICE '✅ Migración completada:';
  RAISE NOTICE '  - ArchivoSubido mejorado con campos de calidad';
  RAISE NOTICE '  - StabilityEvent mejorado con severity, keyType, interpolatedGPS';
  RAISE NOTICE '  - Tabla OperationalKey creada';
  RAISE NOTICE '  - Tabla DataQualityMetrics creada';
  RAISE NOTICE '  - Índices optimizados creados';
  RAISE NOTICE '  - Triggers automáticos configurados';
END $$;

