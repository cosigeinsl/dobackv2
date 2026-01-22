-- ============================================================================
-- MIGRACIÓN: LIMPIEZA DE EVENTOS CON SI > 0.50
-- ============================================================================
-- 
-- Propósito: Eliminar eventos de estabilidad con SI > 0.50 que no deberían
-- haberse guardado según la regla M3.1 (solo generar eventos si SI < 0.50)
--
-- IMPORTANTE:
-- - Ejecutar en modo transacción para poder hacer rollback si es necesario
-- - Hacer backup de BD antes de ejecutar
-- - Validar resultados antes de commit
--
-- Uso:
--   BEGIN;
--   \i database/migrations/limpiar-eventos-si-mayor-050.sql
--   -- Revisar resultados
--   COMMIT;  -- o ROLLBACK; si hay problemas
-- ============================================================================

-- 1. Reporte de eventos a eliminar (ANTES de eliminar)
CREATE TEMP TABLE IF NOT EXISTS eventos_a_eliminar AS
SELECT 
    se.id,
    se."session_id",
    se."timestamp",
    se.type,
    se.severity,
    COALESCE(
        NULLIF(se.details->>'si', '')::numeric,
        NULLIF(se.details#>>'{valores,si}', '')::numeric
    ) as raw_si,
    s."vehicleId",
    v.identifier as vehicle_identifier,
    v.name as vehicle_name
FROM stability_events se
JOIN "Session" s ON se."session_id" = s.id
LEFT JOIN "Vehicle" v ON v.id = s."vehicleId"
WHERE COALESCE(
    NULLIF(se.details->>'si', '')::numeric,
    NULLIF(se.details#>>'{valores,si}', '')::numeric
) > 0.50;

-- 2. Mostrar estadísticas
DO $$
DECLARE
    total_count INTEGER;
    by_session_count INTEGER;
    by_vehicle_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO total_count FROM eventos_a_eliminar;
    SELECT COUNT(DISTINCT "session_id") INTO by_session_count FROM eventos_a_eliminar;
    SELECT COUNT(DISTINCT "vehicleId") INTO by_vehicle_count FROM eventos_a_eliminar;
    
    RAISE NOTICE '========================================';
    RAISE NOTICE 'REPORTE DE EVENTOS A ELIMINAR';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Total de eventos: %', total_count;
    RAISE NOTICE 'Sesiones afectadas: %', by_session_count;
    RAISE NOTICE 'Vehículos afectados: %', by_vehicle_count;
    RAISE NOTICE '========================================';
END $$;

-- 3. Mostrar desglose por sesión (primeras 10)
SELECT 
    "session_id",
    vehicle_identifier,
    vehicle_name,
    COUNT(*) as eventos_count,
    MIN(raw_si) as si_minimo,
    MAX(raw_si) as si_maximo,
    AVG(raw_si) as si_promedio
FROM eventos_a_eliminar
GROUP BY "session_id", vehicle_identifier, vehicle_name
ORDER BY eventos_count DESC
LIMIT 10;

-- 4. Mostrar desglose por severity
SELECT 
    COALESCE(severity, 'NULL') as severity,
    COUNT(*) as count
FROM eventos_a_eliminar
GROUP BY severity
ORDER BY count DESC;

-- 5. ELIMINAR EVENTOS (descomentar para ejecutar)
-- DELETE FROM stability_events
-- WHERE id IN (SELECT id FROM eventos_a_eliminar);

-- 6. Verificar eliminación (después de DELETE)
-- SELECT COUNT(*) as eventos_restantes_con_si_alto
-- FROM stability_events se
-- WHERE COALESCE(
--     NULLIF(se.details->>'si', '')::numeric,
--     NULLIF(se.details#>>'{valores,si}', '')::numeric
-- ) > 0.50;

-- 7. Limpiar tabla temporal
DROP TABLE IF EXISTS eventos_a_eliminar;
