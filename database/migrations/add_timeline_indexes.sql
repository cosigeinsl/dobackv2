-- ================================================
-- OPTIMIZACIÓN TIMELINE: Índices para mejorar 
-- performance de 23-39s a <5s
-- ================================================
-- 
-- PROBLEMA: Timeline carga 113K StabilityMeasurements sin índices
-- SOLUCIÓN: Índices compuestos para queries más rápidos
-- 
-- IMPACTO ESPERADO: 70% reducción de tiempo
-- ================================================

-- 1. Índice compuesto para StabilityMeasurement
--    Query: WHERE sessionId IN (...) ORDER BY timestamp
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_stability_measurement_session_timestamp 
ON "StabilityMeasurement" ("sessionId", timestamp);

-- 2. Índice adicional solo en timestamp (para búsqueda binaria)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_stability_measurement_timestamp 
ON "StabilityMeasurement" (timestamp);

-- 3. Índice compuesto para GpsMeasurement
--    Query: WHERE sessionId IN (...) ORDER BY timestamp
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_gps_measurement_session_timestamp 
ON "GpsMeasurement" ("sessionId", timestamp);

-- 4. Índice compuesto para RotativoMeasurement
--    Query: WHERE sessionId IN (...) ORDER BY timestamp
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_rotativo_measurement_session_timestamp 
ON "RotativoMeasurement" ("sessionId", timestamp);

-- 5. Índice compuesto para stability_events
--    Query: WHERE session_id IN (...) ORDER BY timestamp
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_stability_events_session_timestamp 
ON stability_events (session_id, timestamp);

-- 6. Índice compuesto para speed_violations
--    Query: WHERE sessionId IN (...) ORDER BY timestamp
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_speed_violations_session_timestamp 
ON speed_violations ("sessionId", timestamp);

-- 7. Índice en Geofence para organizationId + enabled
--    Query: WHERE organizationId = ... AND enabled = true
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_geofence_org_enabled 
ON "Geofence" ("organizationId", enabled);

-- ================================================
-- VERIFICACIÓN
-- ================================================
-- 
-- Para verificar que los índices están creados:
-- 
-- SELECT 
--     schemaname,
--     tablename,
--     indexname,
--     indexdef
-- FROM pg_indexes
-- WHERE tablename IN (
--     'StabilityMeasurement',
--     'GPSMeasurement',
--     'RotativoMeasurement',
--     'stability_events',
--     'speed_violations',
--     'Geofence'
-- )
-- ORDER BY tablename, indexname;
-- 
-- ================================================
-- ANÁLISIS DE IMPACTO
-- ================================================
-- 
-- EXPLAIN ANALYZE antes:
--   Seq Scan on "StabilityMeasurement" (~3000ms)
-- 
-- EXPLAIN ANALYZE después:
--   Index Scan using idx_stability_measurement_session_timestamp (~300ms)
-- 
-- Mejora esperada: 10x más rápido
-- ================================================
