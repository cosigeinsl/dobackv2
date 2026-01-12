-- ============================================================================
-- MIGRACIÓN FASE 2: Geography PostGIS para precisión espacial
-- Propuesta: ChatGPT Auditoría DobackSoft - FASE 2
-- Fecha: 2025-11-06
-- Rama: feature/chatgpt-phase2-geography
-- ============================================================================
-- 
-- OBJETIVO: Migrar coordenadas GPS de Float a geography PostGIS
-- BENEFICIO: Distancias en metros reales, queries espaciales nativas
-- BREAKING: No (mantiene lat/lon para compatibilidad)
-- ============================================================================

-- ============================================================================
-- PASO 1: VERIFICAR EXTENSIÓN POSTGIS
-- ============================================================================

-- Verificar que PostGIS está instalado
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_extension WHERE extname = 'postgis'
    ) THEN
        RAISE EXCEPTION 'PostGIS no está instalado. Ejecutar: CREATE EXTENSION postgis;';
    END IF;
END
$$;

-- ============================================================================
-- PASO 2: AÑADIR COLUMNAS GEOGRAPHY
-- ============================================================================

BEGIN;

-- GpsMeasurement: añadir columna geography
ALTER TABLE "GpsMeasurement"
  ADD COLUMN IF NOT EXISTS geog geography(Point, 4326);

COMMENT ON COLUMN "GpsMeasurement".geog IS 
  'Punto geográfico en WGS84. Permite ST_Distance en metros reales.';

-- stability_events: añadir columna geography
ALTER TABLE stability_events
  ADD COLUMN IF NOT EXISTS geog geography(Point, 4326);

COMMENT ON COLUMN stability_events.geog IS 
  'Punto geográfico correlacionado desde GPS. Puede ser NULL si no hay GPS cercano.';

COMMIT;

-- ============================================================================
-- PASO 3: BACKFILL DE DATOS EXISTENTES
-- ============================================================================

BEGIN;

-- Backfill GpsMeasurement: convertir lat/lon existentes a geography
UPDATE "GpsMeasurement"
SET geog = ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
WHERE geog IS NULL
  AND latitude IS NOT NULL
  AND longitude IS NOT NULL
  AND latitude BETWEEN -90 AND 90
  AND longitude BETWEEN -180 AND 180;

-- Backfill stability_events: convertir lat/lon existentes a geography
UPDATE stability_events
SET geog = ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography
WHERE geog IS NULL
  AND lat IS NOT NULL
  AND lon IS NOT NULL
  AND lat BETWEEN -90 AND 90
  AND lon BETWEEN -180 AND 180;

COMMIT;

-- ============================================================================
-- PASO 4: CORRELACIÓN GPS PARA EVENTOS SIN COORDENADAS
-- ============================================================================
-- Backfill de eventos de estabilidad que no tienen GPS pero pueden 
-- correlacionarse con puntos GPS cercanos (ventana ±30 segundos)

BEGIN;

UPDATE stability_events se
SET geog = (
  SELECT gm.geog
  FROM "GpsMeasurement" gm
  WHERE gm."sessionId" = se.session_id
    AND gm.geog IS NOT NULL
    AND ABS(EXTRACT(EPOCH FROM (gm.timestamp - se.timestamp))) <= 30
  ORDER BY ABS(EXTRACT(EPOCH FROM (gm.timestamp - se.timestamp)))
  LIMIT 1
),
lat = (
  SELECT gm.latitude
  FROM "GpsMeasurement" gm
  WHERE gm."sessionId" = se.session_id
    AND gm.geog IS NOT NULL
    AND ABS(EXTRACT(EPOCH FROM (gm.timestamp - se.timestamp))) <= 30
  ORDER BY ABS(EXTRACT(EPOCH FROM (gm.timestamp - se.timestamp)))
  LIMIT 1
),
lon = (
  SELECT gm.longitude
  FROM "GpsMeasurement" gm
  WHERE gm."sessionId" = se.session_id
    AND gm.geog IS NOT NULL
    AND ABS(EXTRACT(EPOCH FROM (gm.timestamp - se.timestamp))) <= 30
  ORDER BY ABS(EXTRACT(EPOCH FROM (gm.timestamp - se.timestamp)))
  LIMIT 1
),
"interpolatedGPS" = true
WHERE se.geog IS NULL
  AND se.lat IS NULL
  AND EXISTS (
    SELECT 1 FROM "GpsMeasurement" gm
    WHERE gm."sessionId" = se.session_id
      AND gm.geog IS NOT NULL
      AND ABS(EXTRACT(EPOCH FROM (gm.timestamp - se.timestamp))) <= 30
  );

COMMIT;

-- ============================================================================
-- PASO 5: CREAR ÍNDICES ESPACIALES GIST
-- ============================================================================

BEGIN;

-- Índice GIST para GpsMeasurement (queries espaciales rápidas)
CREATE INDEX IF NOT EXISTS idx_gps_geog 
  ON "GpsMeasurement" USING GIST (geog);

-- Índice GIST para stability_events (clustering PostGIS)
CREATE INDEX IF NOT EXISTS idx_stability_events_geog 
  ON stability_events USING GIST (geog);

-- Índice compuesto para queries frecuentes (session + timestamp + geog)
CREATE INDEX IF NOT EXISTS idx_gps_session_time_geog
  ON "GpsMeasurement" ("sessionId", timestamp, geog)
  WHERE geog IS NOT NULL;

COMMIT;

-- ============================================================================
-- PASO 6: ESTADÍSTICAS PARA OPTIMIZADOR
-- ============================================================================

-- Actualizar estadísticas para mejorar planes de ejecución
ANALYZE "GpsMeasurement";
ANALYZE stability_events;

-- ============================================================================
-- VERIFICACIÓN POST-MIGRACIÓN
-- ============================================================================

-- 1. Verificar que las columnas se crearon
SELECT 
    table_name,
    column_name,
    data_type,
    udt_name
FROM information_schema.columns
WHERE (table_name = 'GpsMeasurement' OR table_name = 'stability_events')
  AND column_name = 'geog'
ORDER BY table_name;

-- 2. Verificar índices GIST creados
SELECT 
    schemaname,
    tablename,
    indexname,
    indexdef
FROM pg_indexes
WHERE indexname LIKE '%geog%'
ORDER BY tablename, indexname;

-- 3. Estadísticas de cobertura
SELECT 
    'GpsMeasurement' as tabla,
    COUNT(*) as total_registros,
    COUNT(geog) as registros_con_geog,
    ROUND(COUNT(geog)::numeric / NULLIF(COUNT(*), 0) * 100, 2) as porcentaje_cobertura
FROM "GpsMeasurement"
UNION ALL
SELECT 
    'stability_events' as tabla,
    COUNT(*) as total_registros,
    COUNT(geog) as registros_con_geog,
    ROUND(COUNT(geog)::numeric / NULLIF(COUNT(*), 0) * 100, 2) as porcentaje_cobertura
FROM stability_events;

-- 4. Test de distancia real (ejemplo con 2 puntos)
-- Comparar Haversine (aproximado) vs ST_Distance (real)
SELECT 
    'Test distancia PostGIS' as descripcion,
    ST_Distance(
        ST_SetSRID(ST_MakePoint(-3.7038, 40.4168), 4326)::geography,  -- Madrid
        ST_SetSRID(ST_MakePoint(-3.8879, 40.3877), 4326)::geography   -- Alcorcón
    ) as distancia_metros;

-- 5. Verificar interpolaciones GPS realizadas
SELECT 
    COUNT(*) as eventos_interpolados,
    ROUND(COUNT(*)::numeric / NULLIF((SELECT COUNT(*) FROM stability_events), 0) * 100, 2) as porcentaje
FROM stability_events
WHERE "interpolatedGPS" = true;

-- ============================================================================
-- NOTAS IMPORTANTES
-- ============================================================================

-- ✅ COMPATIBILIDAD: lat/lon se mantienen intactos
-- ✅ ROLLBACK: Simplemente eliminar columna geog si es necesario
-- ✅ PERFORMANCE: GIST permite queries espaciales O(log n)
-- ✅ PRECISIÓN: geography usa elipsoide WGS84 real, no aproximaciones
-- ✅ QUERIES: Usar ST_Distance, ST_DWithin, ST_ClusterDBSCAN

-- SIGUIENTE FASE: Actualizar código TypeScript para usar geog en queries

-- ============================================================================
-- ROLLBACK PLAN (opcional)
-- ============================================================================

/*
BEGIN;

-- Eliminar índices
DROP INDEX IF EXISTS idx_gps_geog;
DROP INDEX IF EXISTS idx_stability_events_geog;
DROP INDEX IF EXISTS idx_gps_session_time_geog;

-- Eliminar columnas
ALTER TABLE "GpsMeasurement" DROP COLUMN IF EXISTS geog;
ALTER TABLE stability_events DROP COLUMN IF EXISTS geog;

COMMIT;
*/



















