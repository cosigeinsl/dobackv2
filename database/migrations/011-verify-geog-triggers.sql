-- ============================================================
-- 011-verify-geog-triggers.sql
-- Verificar que los triggers de geog estén activos y funcionando
-- ============================================================

BEGIN;

-- =======================
-- 1. VERIFICAR TRIGGERS DE GPS
-- =======================

-- Verificar que el trigger existe
DO $$
DECLARE
    trigger_exists BOOLEAN;
BEGIN
    SELECT EXISTS (
        SELECT 1 FROM pg_trigger 
        WHERE tgname = 'trg_gps_update_geog'
    ) INTO trigger_exists;
    
    IF trigger_exists THEN
        RAISE NOTICE '✅ Trigger trg_gps_update_geog existe';
    ELSE
        RAISE WARNING '❌ Trigger trg_gps_update_geog NO existe';
    END IF;
END $$;

-- Verificar que la función existe
DO $$
DECLARE
    function_exists BOOLEAN;
BEGIN
    SELECT EXISTS (
        SELECT 1 FROM pg_proc 
        WHERE proname = 'gps_update_geog'
    ) INTO function_exists;
    
    IF function_exists THEN
        RAISE NOTICE '✅ Función gps_update_geog existe';
    ELSE
        RAISE WARNING '❌ Función gps_update_geog NO existe';
    END IF;
END $$;

-- =======================
-- 2. VERIFICAR COLUMNA GEOG EN GPS
-- =======================

DO $$
DECLARE
    col_exists BOOLEAN;
    total_records BIGINT;
    records_with_geog BIGINT;
    records_without_geog BIGINT;
    records_with_lat_lon BIGINT;
BEGIN
    -- Verificar columna
    SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'GpsMeasurement' AND column_name = 'geog'
    ) INTO col_exists;
    
    IF col_exists THEN
        RAISE NOTICE '✅ Columna geog existe en GpsMeasurement';
        
        -- Contar registros
        SELECT COUNT(*) INTO total_records FROM "GpsMeasurement";
        SELECT COUNT(*) INTO records_with_geog FROM "GpsMeasurement" WHERE geog IS NOT NULL;
        SELECT COUNT(*) INTO records_without_geog FROM "GpsMeasurement" WHERE geog IS NULL;
        SELECT COUNT(*) INTO records_with_lat_lon 
        FROM "GpsMeasurement" 
        WHERE longitude IS NOT NULL AND latitude IS NOT NULL;
        
        RAISE NOTICE '   Total registros: %', total_records;
        RAISE NOTICE '   Con geog: % (%.2f%%)', records_with_geog, 
            CASE WHEN total_records > 0 THEN (records_with_geog::FLOAT / total_records * 100) ELSE 0 END;
        RAISE NOTICE '   Sin geog: % (%.2f%%)', records_without_geog,
            CASE WHEN total_records > 0 THEN (records_without_geog::FLOAT / total_records * 100) ELSE 0 END;
        RAISE NOTICE '   Con lat/lon pero sin geog: %', (records_with_lat_lon - records_with_geog);
    ELSE
        RAISE WARNING '❌ Columna geog NO existe en GpsMeasurement';
    END IF;
END $$;

-- =======================
-- 3. VERIFICAR COLUMNA GEOG EN STABILITY_EVENTS
-- =======================

DO $$
DECLARE
    col_exists BOOLEAN;
    total_events BIGINT;
    events_with_geog BIGINT;
    events_without_geog BIGINT;
    events_with_lat_lon BIGINT;
BEGIN
    -- Verificar columna
    SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'stability_events' AND column_name = 'geog'
    ) INTO col_exists;
    
    IF col_exists THEN
        RAISE NOTICE '✅ Columna geog existe en stability_events';
        
        -- Contar registros
        SELECT COUNT(*) INTO total_events FROM stability_events;
        SELECT COUNT(*) INTO events_with_geog FROM stability_events WHERE geog IS NOT NULL;
        SELECT COUNT(*) INTO events_without_geog FROM stability_events WHERE geog IS NULL;
        SELECT COUNT(*) INTO events_with_lat_lon 
        FROM stability_events 
        WHERE lon IS NOT NULL AND lat IS NOT NULL;
        
        RAISE NOTICE '   Total eventos: %', total_events;
        RAISE NOTICE '   Con geog: % (%.2f%%)', events_with_geog,
            CASE WHEN total_events > 0 THEN (events_with_geog::FLOAT / total_events * 100) ELSE 0 END;
        RAISE NOTICE '   Sin geog: % (%.2f%%)', events_without_geog,
            CASE WHEN total_events > 0 THEN (events_without_geog::FLOAT / total_events * 100) ELSE 0 END;
        RAISE NOTICE '   Con lat/lon pero sin geog: %', (events_with_lat_lon - events_with_geog);
    ELSE
        RAISE WARNING '❌ Columna geog NO existe en stability_events';
    END IF;
END $$;

-- =======================
-- 4. PROBAR TRIGGER (si existe)
-- =======================

DO $$
DECLARE
    test_id TEXT;
    test_geog geography;
BEGIN
    -- Crear registro de prueba
    INSERT INTO "GpsMeasurement" (
        "sessionId", timestamp, latitude, longitude, 
        speed, satellites, "createdAt", "updatedAt"
    )
    SELECT 
        s.id, 
        NOW(), 
        40.4168,  -- Madrid lat
        -3.7038,  -- Madrid lon
        0, 0, NOW(), NOW()
    FROM "Session" s
    LIMIT 1
    RETURNING id, geog INTO test_id, test_geog;
    
    IF test_geog IS NOT NULL THEN
        RAISE NOTICE '✅ Trigger funciona: geog se pobló automáticamente para registro de prueba %', test_id;
    ELSE
        RAISE WARNING '❌ Trigger NO funciona: geog es NULL para registro de prueba %', test_id;
    END IF;
    
    -- Limpiar registro de prueba
    DELETE FROM "GpsMeasurement" WHERE id = test_id;
END $$;

COMMIT;

-- =======================
-- RESUMEN FINAL
-- =======================

SELECT 
    'Verificación completada' as status,
    NOW() as verified_at;
