-- ============================================================================
-- MIGRACIÓN: Constraints y validaciones críticas
-- Propuesta: ChatGPT Auditoría DobackSoft
-- Fecha: 2025-11-06
-- Rama: feature/chatgpt-critical-fixes
-- ============================================================================

-- PASO 1: LIMPIEZA DE DATOS INVÁLIDOS (EJECUTAR ANTES DE CONSTRAINTS)
-- ============================================================================

BEGIN;

-- Limpiar SI fuera de rango [0,1]
UPDATE "StabilityMeasurement" 
SET si = 1.0 
WHERE si > 1.0;

UPDATE "StabilityMeasurement" 
SET si = 0.0 
WHERE si < 0.0;

-- Limpiar GPS fuera de España
DELETE FROM "GpsMeasurement" 
WHERE latitude NOT BETWEEN 35 AND 45 
   OR longitude NOT BETWEEN -10 AND 5;

-- Limpiar velocidades anómalas
UPDATE "GpsMeasurement" 
SET speed = 200 
WHERE speed > 200;

UPDATE "GpsMeasurement" 
SET speed = 0 
WHERE speed < 0;

-- Limpiar satélites fuera de rango
UPDATE "GpsMeasurement" 
SET satellites = 0 
WHERE satellites < 0 OR satellites > 32;

-- Limpiar aceleraciones anómalas (físicamente imposibles)
UPDATE "StabilityMeasurement" 
SET ax = 0 
WHERE ax NOT BETWEEN -50 AND 50;

UPDATE "StabilityMeasurement" 
SET ay = 0 
WHERE ay NOT BETWEEN -50 AND 50;

UPDATE "StabilityMeasurement" 
SET az = 9.81 
WHERE az NOT BETWEEN -50 AND 50;

-- Limpiar sesiones con timestamps inválidos
UPDATE "Session" 
SET "endTime" = "startTime" + INTERVAL '1 hour'
WHERE "endTime" IS NOT NULL AND "endTime" <= "startTime";

-- Limpiar segmentos con duraciones negativas
DELETE FROM operational_state_segments 
WHERE "endTime" <= "startTime";

COMMIT;

-- ============================================================================
-- PASO 2: AÑADIR CONSTRAINTS DE VALIDACIÓN
-- ============================================================================

BEGIN;

-- ✅ StabilityMeasurement: SI en rango [0,1]
ALTER TABLE "StabilityMeasurement"
  ADD CONSTRAINT chk_si_range 
  CHECK (si BETWEEN 0 AND 1);

-- ✅ StabilityMeasurement: Aceleraciones físicamente posibles
ALTER TABLE "StabilityMeasurement"
  ADD CONSTRAINT chk_accel_sane 
  CHECK (
    ax BETWEEN -50 AND 50 AND 
    ay BETWEEN -50 AND 50 AND 
    az BETWEEN -50 AND 50
  );

-- ✅ GpsMeasurement: Velocidad válida
ALTER TABLE "GpsMeasurement"
  ADD CONSTRAINT chk_speed_sane 
  CHECK (speed BETWEEN 0 AND 200);

-- ✅ GpsMeasurement: Coordenadas en España
ALTER TABLE "GpsMeasurement"
  ADD CONSTRAINT chk_lat_lon 
  CHECK (
    latitude BETWEEN 35 AND 45 AND 
    longitude BETWEEN -10 AND 5
  );

-- ✅ GpsMeasurement: Satélites válidos
ALTER TABLE "GpsMeasurement"
  ADD CONSTRAINT chk_satellites 
  CHECK (satellites BETWEEN 0 AND 32);

-- ✅ Session: Timestamps coherentes
ALTER TABLE "Session"
  ADD CONSTRAINT chk_session_time 
  CHECK ("endTime" IS NULL OR "endTime" > "startTime");

-- ✅ OperationalStateSegment: Duración positiva
ALTER TABLE operational_state_segments
  ADD CONSTRAINT chk_segment_time 
  CHECK ("endTime" > "startTime");

-- ✅ OperationalStateSegment: Clave válida (0-5)
ALTER TABLE operational_state_segments
  ADD CONSTRAINT chk_clave_range 
  CHECK (clave BETWEEN 0 AND 5);

COMMIT;

-- ============================================================================
-- VERIFICACIÓN POST-MIGRACIÓN
-- ============================================================================

-- Verificar que los constraints se aplicaron
SELECT 
    conname as constraint_name, 
    conrelid::regclass as table_name,
    pg_get_constraintdef(oid) as definition
FROM pg_constraint
WHERE conname LIKE 'chk_%'
ORDER BY conrelid::regclass::text, conname;

-- Contar registros afectados por limpieza
SELECT 'StabilityMeasurement' as tabla, COUNT(*) as total FROM "StabilityMeasurement"
UNION ALL
SELECT 'GpsMeasurement', COUNT(*) FROM "GpsMeasurement"
UNION ALL
SELECT 'Session', COUNT(*) FROM "Session"
UNION ALL
SELECT 'operational_state_segments', COUNT(*) FROM operational_state_segments;

