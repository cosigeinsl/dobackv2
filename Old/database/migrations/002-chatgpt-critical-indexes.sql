-- ============================================================================
-- MIGRACIÓN: Índices críticos para performance
-- Propuesta: ChatGPT Auditoría DobackSoft + Cursor (adicionales)
-- Fecha: 2025-11-06
-- Rama: feature/chatgpt-critical-fixes
-- ============================================================================

BEGIN;

-- ============================================================================
-- ÍNDICES PROPUESTOS POR CHATGPT
-- ============================================================================

-- ✅ Session: Por organización y tiempo
CREATE INDEX IF NOT EXISTS idx_session_org_time 
  ON "Session"("organizationId", "startTime");

-- ✅ stability_events: Por sesión y timestamp
CREATE INDEX IF NOT EXISTS idx_events_session_ts 
  ON stability_events(session_id, "timestamp" DESC);

-- ✅ GpsMeasurement: Por sesión y timestamp
CREATE INDEX IF NOT EXISTS idx_gps_session_ts 
  ON "GpsMeasurement"("sessionId", "timestamp");

-- ✅ operational_state_segments: Por sesión y clave
CREATE INDEX IF NOT EXISTS idx_segments_session_clave 
  ON operational_state_segments("sessionId", clave);

-- ============================================================================
-- ÍNDICES ADICIONALES CRÍTICOS (Cursor)
-- ============================================================================

-- ✅ Geofence: Por organización y habilitado (Radar.com)
CREATE INDEX IF NOT EXISTS idx_geofence_org 
  ON "Geofence"("organizationId", "enabled");

-- ✅ Vehicle: Por organización y activo (muy usado)
CREATE INDEX IF NOT EXISTS idx_vehicle_org 
  ON "Vehicle"("organizationId", "active");

-- ✅ ProcessingReport: Por estado y fecha
CREATE INDEX IF NOT EXISTS idx_processing_status 
  ON "ProcessingReport"("status", "createdAt" DESC);

-- ✅ ProcessingReport: Por organización
CREATE INDEX IF NOT EXISTS idx_processing_org 
  ON "ProcessingReport"("organizationId");

-- ✅ User: Por organización (filtros)
CREATE INDEX IF NOT EXISTS idx_user_org 
  ON "User"("organizationId");

-- ✅ stability_events: Por severidad (hotspots)
CREATE INDEX IF NOT EXISTS idx_events_severity 
  ON stability_events(severity);

-- ✅ stability_events: Compuesto para hotspots
CREATE INDEX IF NOT EXISTS idx_events_org_severity 
  ON stability_events(session_id, severity, "timestamp" DESC);

-- ✅ GpsMeasurement: Para cálculo de distancia
CREATE INDEX IF NOT EXISTS idx_gps_session_timestamp_asc 
  ON "GpsMeasurement"("sessionId", "timestamp" ASC);

-- ============================================================================
-- VERIFICACIÓN POST-MIGRACIÓN
-- ============================================================================

-- Listar todos los índices creados
SELECT 
    schemaname,
    tablename,
    indexname,
    indexdef
FROM pg_indexes
WHERE indexname LIKE 'idx_%'
ORDER BY tablename, indexname;

-- Estadísticas de uso de índices (ejecutar después de uso real)
SELECT 
    schemaname,
    tablename,
    indexname,
    idx_scan as num_scans,
    idx_tup_read as tuples_read,
    idx_tup_fetch as tuples_fetched
FROM pg_stat_user_indexes
WHERE indexname LIKE 'idx_%'
ORDER BY idx_scan DESC;

COMMIT;

-- ============================================================================
-- NOTAS DE PERFORMANCE
-- ============================================================================

-- Para verificar si un índice se usa:
-- EXPLAIN ANALYZE SELECT ... 
-- Buscar "Index Scan" vs "Seq Scan"

-- Para ver tamaño de índices:
-- SELECT pg_size_pretty(pg_relation_size('idx_session_org_time'));

-- Para reindexar si es necesario:
-- REINDEX INDEX CONCURRENTLY idx_session_org_time;

