-- Verificación de índices creados en Sprint 1
-- Ejecutar en PostgreSQL

-- 1. Verificar que los índices existen
SELECT 
    schemaname,
    tablename,
    indexname,
    indexdef
FROM pg_indexes 
WHERE indexname IN (
    'idx_adv_kpi_org_vehicle_date',
    'idx_speed_org_type_time',
    'idx_stability_session_sev_time'
)
ORDER BY tablename;

-- 2. Verificar tamaño de índices
SELECT
    indexrelname AS index_name,
    pg_size_pretty(pg_relation_size(indexrelid)) AS index_size,
    idx_scan AS number_of_scans,
    idx_tup_read AS tuples_read,
    idx_tup_fetch AS tuples_fetched
FROM pg_stat_user_indexes
WHERE indexrelname IN (
    'idx_adv_kpi_org_vehicle_date',
    'idx_speed_org_type_time',
    'idx_stability_session_sev_time'
);

-- 3. Test query performance (AdvancedVehicleKPI)
-- IMPORTANTE: Reemplazar 'org-id-aqui' con un organizationId real de tu BD
EXPLAIN ANALYZE
SELECT * FROM "AdvancedVehicleKPI"
WHERE "organizationId" = 'org-id-aqui'
  AND "vehicleId" = (SELECT id FROM "Vehicle" LIMIT 1)
ORDER BY "date" DESC
LIMIT 100;

-- Buscar en el resultado: "Index Scan using idx_adv_kpi_org_vehicle_date"
-- Tiempo esperado: <50ms (vs >300ms sin índice)

-- 4. Test query performance (speed_violations)
EXPLAIN ANALYZE
SELECT * FROM "speed_violations"
WHERE "organizationId" = 'org-id-aqui'
  AND "violationType" = 'GRAVE'
ORDER BY "timestamp" DESC
LIMIT 100;

-- Buscar: "Index Scan using idx_speed_org_type_time"
-- Tiempo esperado: <50ms

-- 5. Test query performance (stability_events)
EXPLAIN ANALYZE
SELECT * FROM "stability_events"
WHERE "session_id" = (SELECT id FROM "Session" LIMIT 1)
  AND "severity" = 'GRAVE'
ORDER BY "timestamp" DESC
LIMIT 100;

-- Buscar: "Index Scan using idx_stability_session_sev_time"
-- Tiempo esperado: <50ms

-- 6. Comparar todos los índices de las tablas afectadas
SELECT
    t.tablename,
    i.indexname,
    i.indexdef,
    pg_size_pretty(pg_relation_size(i.indexname::regclass)) as size
FROM pg_indexes i
JOIN pg_tables t ON i.tablename = t.tablename
WHERE t.tablename IN ('AdvancedVehicleKPI', 'speed_violations', 'stability_events')
  AND t.schemaname = 'public'
ORDER BY t.tablename, i.indexname;
